from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest

from safety.llm_client import extract_json, _strip_images_from_messages, _append_vision_fallback_note, _backoff_seconds


class TestExtractJson:
    def test_direct_json(self):
        result = extract_json('{"key": "value"}')
        assert result == {"key": "value"}

    def test_fenced_code_block(self):
        result = extract_json('Some text\n```json\n{"key": "value"}\n```\nmore text')
        assert result == {"key": "value"}

    def test_fenced_code_block_no_lang(self):
        result = extract_json('```\n{"key": "value"}\n```')
        assert result == {"key": "value"}

    def test_braces_in_text(self):
        result = extract_json('Here is the JSON: {"nested": {"key": "value"}}')
        assert result == {"nested": {"key": "value"}}

    def test_invalid_json_raises(self):
        with pytest.raises(ValueError, match="LLM response is not valid JSON"):
            extract_json("This is not JSON at all")

    def test_empty_string_raises(self):
        with pytest.raises(ValueError):
            extract_json("")

    def test_error_message_shows_first_chars(self):
        text = "a" * 500
        with pytest.raises(ValueError, match=r"First 300 chars"):
            extract_json(text)


class TestStripImagesFromMessages:
    def test_text_only_message_preserved(self):
        msgs = [{"role": "user", "content": "Hello"}]
        result = _strip_images_from_messages(msgs)
        assert result == msgs

    def test_image_content_stripped(self):
        msgs = [{"role": "user", "content": [
            {"type": "text", "text": "Describe this"},
            {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,abc"}},
        ]}]
        result = _strip_images_from_messages(msgs)
        assert result[0]["content"] == "Describe this"

    def test_multiple_text_parts_joined(self):
        msgs = [{"role": "user", "content": [
            {"type": "text", "text": "Part 1"},
            {"type": "image_url", "image_url": {"url": "data:..."}},
            {"type": "text", "text": "Part 2"},
        ]}]
        result = _strip_images_from_messages(msgs)
        assert "Part 1" in result[0]["content"]
        assert "Part 2" in result[0]["content"]

    def test_only_image_no_text(self):
        msgs = [{"role": "user", "content": [
            {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,abc"}},
        ]}]
        result = _strip_images_from_messages(msgs)
        assert result[0]["content"] == ""


class TestAppendVisionFallbackNote:
    def test_note_appended_to_last_user_message(self):
        msgs = [
            {"role": "system", "content": "You are helpful"},
            {"role": "user", "content": "Describe this image"},
        ]
        result = _append_vision_fallback_note(msgs)
        assert "NOTE: Image could not be analyzed" in result[1]["content"]

    def test_list_content_handled(self):
        msgs = [{"role": "user", "content": [
            {"type": "text", "text": "Describe"},
        ]}]
        result = _append_vision_fallback_note(msgs)
        assert "NOTE:" in result[0]["content"]

    def test_does_not_mutate_original(self):
        msgs = [{"role": "user", "content": "Original text"}]
        original_content = msgs[0]["content"]
        _append_vision_fallback_note(msgs)
        assert msgs[0]["content"] == original_content


class TestBackoffSeconds:
    def test_backoff_increases_with_attempts(self):
        with patch("safety.llm_client.settings") as mock_settings:
            mock_settings.base_delay_ms = 1000
            mock_settings.max_delay_ms = 16000
            b1 = _backoff_seconds(0)
            b2 = _backoff_seconds(1)
            b3 = _backoff_seconds(2)
            assert b1 <= b2 <= b3

    def test_backoff_capped(self):
        with patch("safety.llm_client.settings") as mock_settings:
            mock_settings.base_delay_ms = 1000
            mock_settings.max_delay_ms = 2000
            b = _backoff_seconds(10)
            assert b <= 2.0  # max_delay_ms / 1000


def test_extract_json_strips_whitespace():
    result = extract_json("  \n  {\"a\": 1}  \n  ")
    assert result == {"a": 1}
