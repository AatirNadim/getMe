import json
import unittest
from unittest.mock import Mock, patch
from urllib.parse import quote_plus

from requests import Response

from getme_python_sdk import GetMeClient


def response(body, status=200):
    result = Response()
    result.status_code = status
    result._content = body.encode("utf-8")
    result.encoding = "utf-8"
    return result


class ClientContractTests(unittest.TestCase):
    def setUp(self):
        with patch.dict("os.environ", {"GETME_SOCK_PATH": "/tmp/getme-sdk-test.sock"}):
            with patch("getme_python_sdk.core.client.load_dotenv"):
                self.client = GetMeClient()
        self.client.unix_session.close()
        self.client.unix_session = Mock()
        self.base_url = f"http+unix://{quote_plus('/tmp/getme-sdk-test.sock')}"

    def test_get_preserves_json_text_and_encodes_keys_as_parameters(self):
        self.client.unix_session.get.return_value = response('{"name":"Ada"}')
        key = "user+admin &=/雪"
        self.assertEqual(self.client.get(key), '{"name":"Ada"}')
        self.client.unix_session.get.assert_called_once_with(
            f"{self.base_url}/get", params={"key": key}
        )

    def test_json_helpers_round_trip_a_document(self):
        self.client.unix_session.post.return_value = response("Write succeeded\n")
        self.client.unix_session.get.return_value = response('{"name":"Ada"}')
        self.assertEqual(self.client.put_json("profile", {"name": "Ada"}), "Write succeeded\n")
        self.assertEqual(self.client.get_json("profile"), {"name": "Ada"})
        args, kwargs = self.client.unix_session.post.call_args
        self.assertEqual(args, (f"{self.base_url}/put",))
        self.assertEqual(json.loads(kwargs["data"]), {"key": "profile", "value": '{"name":"Ada"}'})

    def test_put_accepts_plain_text_success(self):
        self.client.unix_session.post.return_value = response("Write succeeded\n")
        self.assertEqual(self.client.put("key1", "value1"), "Write succeeded\n")
        args, kwargs = self.client.unix_session.post.call_args
        self.assertEqual(args, (f"{self.base_url}/put",))
        self.assertEqual(json.loads(kwargs["data"]), {"key": "key1", "value": "value1"})

    def test_delete_and_clear_use_core_routes(self):
        self.client.unix_session.delete.return_value = response("Deleted\n")
        self.client.delete("key1")
        self.client.unix_session.delete.assert_called_with(
            f"{self.base_url}/delete", params={"key": "key1"}
        )
        self.client.clearStore()
        self.client.unix_session.delete.assert_called_with(f"{self.base_url}/clearStore")

    def test_batch_requests_and_partial_results_match_core_contract(self):
        cases = [
            ("batch_put", "post", "/batch-put", {"key1": "value1"}, {"key1": "value1"},
             {"successful": 1, "failed": {"key2": "write failed"}}),
            ("batch_get", "post", "/batch-get", ["key1", "missing"], {"keys": ["key1", "missing"]},
             {"found": {"key1": "007"}, "notFound": ["missing"], "errors": {"key2": "read failed"}}),
            ("batch_delete", "delete", "/batch-delete", ["key1"], {"keys": ["key1"]},
             {"successful": 1, "failed": {"key2": "delete failed"}}),
        ]
        for operation, method, route, argument, payload, result in cases:
            with self.subTest(operation=operation):
                transport = getattr(self.client.unix_session, method)
                transport.return_value = response(json.dumps(result))
                self.assertEqual(getattr(self.client, operation)(argument), result)
                args, kwargs = transport.call_args
                self.assertEqual(args, (f"{self.base_url}{route}",))
                self.assertEqual(json.loads(kwargs["data"]), payload)
                self.assertEqual(kwargs["headers"]["Content-Type"], "application/json")

    def test_http_errors_are_not_treated_as_success(self):
        cases = [
            ("get", "get", ("missing",), 404),
            ("put", "post", ("key", "value"), 500),
            ("delete", "delete", ("key",), 500),
            ("clearStore", "delete", (), 500),
            ("batch_put", "post", ({"key": "value"},), 500),
            ("batch_get", "post", ([],), 400),
            ("batch_delete", "delete", ([],), 400),
        ]
        for operation, method, args, status in cases:
            with self.subTest(operation=operation):
                getattr(self.client.unix_session, method).return_value = response("core error", status)
                with self.assertRaisesRegex(Exception, "core error"):
                    getattr(self.client, operation)(*args)

    def test_get_json_rejects_invalid_json(self):
        self.client.unix_session.get.return_value = response("plain text")
        with self.assertRaisesRegex(Exception, "not valid JSON"):
            self.client.get_json("key")


if __name__ == "__main__":
    unittest.main()
