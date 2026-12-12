"""JSON request bodies in this API are objects ({"key": "value"}).

A list or a bare value is a mistake by the client. Without this, views that read `request.data.get(...)`
crashed with a 500 on `[]`; now the caller gets a 400 that says what to send.
"""

from rest_framework.exceptions import ParseError
from rest_framework.parsers import JSONParser


class ObjectJSONParser(JSONParser):
    def parse(self, stream, media_type=None, parser_context=None):
        data = super().parse(stream, media_type, parser_context)
        if not isinstance(data, dict):
            raise ParseError('Send a JSON object, like {"key": "value"}.')
        return data
