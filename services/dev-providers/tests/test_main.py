import asyncio
import os
import time
import unittest
from unittest.mock import patch

from dev_providers import main
from dev_providers.main import ProviderUnavailable


class DevProvidersMainTests(unittest.TestCase):
    def setUp(self):
        main._negative_cache.clear()

    def tearDown(self):
        main._negative_cache.clear()

    def test_concurrent_yfinance_calls_do_not_starve_in_default_worker_pool(self):
        def slow_provider_call(index: int) -> int:
            time.sleep(0.15)
            return index

        async def run_batch() -> list[int]:
            return await asyncio.gather(
                *(
                    main._bounded_call("yfinance", lambda idx=i: slow_provider_call(idx), timeout=0.35)
                    for i in range(6)
                )
            )

        results = asyncio.run(run_batch())
        self.assertEqual(results, [0, 1, 2, 3, 4, 5])

    def test_max_workers_reads_env_with_safe_fallback(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("DEV_PROVIDERS_MAX_WORKERS", None)
            os.environ.pop("DEV_PROVIDERS_YFINANCE_MAX_WORKERS", None)
            self.assertEqual(main._max_workers("DEV_PROVIDERS_YFINANCE_MAX_WORKERS"), 8)

        with patch.dict(os.environ, {"DEV_PROVIDERS_MAX_WORKERS": "12"}, clear=False):
            os.environ.pop("DEV_PROVIDERS_YFINANCE_MAX_WORKERS", None)
            self.assertEqual(main._max_workers("DEV_PROVIDERS_YFINANCE_MAX_WORKERS"), 12)

        with patch.dict(
            os.environ,
            {"DEV_PROVIDERS_MAX_WORKERS": "12", "DEV_PROVIDERS_YFINANCE_MAX_WORKERS": "16"},
            clear=False,
        ):
            self.assertEqual(main._max_workers("DEV_PROVIDERS_YFINANCE_MAX_WORKERS"), 16)

        for invalid in ("0", "-4", "not-an-int", "   "):
            with patch.dict(os.environ, {"DEV_PROVIDERS_MAX_WORKERS": invalid}, clear=False):
                os.environ.pop("DEV_PROVIDERS_YFINANCE_MAX_WORKERS", None)
                self.assertEqual(main._max_workers("DEV_PROVIDERS_YFINANCE_MAX_WORKERS"), 8)

    def test_negative_cache_sweeps_expired_entries_and_enforces_max_entries(self):
        clock = [1000.0]
        err = ProviderUnavailable("missing_coverage", False, "yfinance: no bars")

        with (
            patch.object(main.time, "monotonic", side_effect=lambda: clock[0]),
            patch.object(main, "NEGATIVE_CACHE_MAX_ENTRIES", 3),
        ):
            main._cache_unavailable("k1", err)
            clock[0] += 10.0
            main._cache_unavailable("k2", err)
            clock[0] += 10.0
            main._cache_unavailable("k3", err)
            self.assertEqual(len(main._negative_cache), 3)

            clock[0] += 5.0
            main._cache_unavailable("k4", err)
            self.assertEqual(len(main._negative_cache), 3)
            self.assertIsNone(main._negative_cache_get("k1"))
            self.assertIsNotNone(main._negative_cache_get("k2"))
            self.assertIsNotNone(main._negative_cache_get("k3"))
            self.assertIsNotNone(main._negative_cache_get("k4"))

            clock[0] += 30.0
            main._cache_unavailable("k4", err)
            clock[0] += 20.0
            main._cache_unavailable("k5", err)
            self.assertNotIn("k2", main._negative_cache)
            self.assertIsNotNone(main._negative_cache_get("k3"))
            self.assertIsNotNone(main._negative_cache_get("k4"))
            self.assertIsNotNone(main._negative_cache_get("k5"))
            self.assertEqual(len(main._negative_cache), 3)


if __name__ == "__main__":
    unittest.main()
