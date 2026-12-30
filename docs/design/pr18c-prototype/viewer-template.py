"""Inspect the two checked-in viewer templates before embedding any image data."""
from html.parser import HTMLParser
import json
import sys


class ViewerTemplate(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parents = []
        self.policy = None
        self.script = None

    def handle_starttag(self, tag, attrs):
        if tag == 'meta' and any(name == 'http-equiv' and (value or '').lower() == 'content-security-policy'
                                 for name, value in attrs):
            if self.parents != ['html', 'head'] or self.policy is not None:
                raise ValueError('Expected one policy in the head')
            self.policy = self.get_starttag_text()
        if tag == 'script':
            if self.parents != ['html', 'body'] or self.script is not None or attrs:
                raise ValueError('Expected one plain inline script directly in the body')
            if not self.policy:
                raise ValueError('Missing policy before the script')
            self.script = ''
        if any(name.startswith('on') for name, _ in attrs):
            raise ValueError('Unexpected inline script handler')
        # Both templates explicitly close all elements except these void elements.
        if tag not in ('meta', 'input', 'img'):
            self.parents.append(tag)

    def handle_endtag(self, tag):
        if not self.parents or self.parents.pop() != tag:
            raise ValueError('Malformed viewer script or template structure')

    def handle_data(self, data):
        if self.parents and self.parents[-1] == 'script':
            self.script += data


parser = ViewerTemplate()
try:
    parser.feed(sys.stdin.buffer.read().decode('utf-8'))
    parser.close()
    if parser.parents or not parser.script:
        raise ValueError('Missing or incomplete viewer script')
    print(json.dumps({'policy': parser.policy, 'script': parser.script}))
except ValueError as error:
    sys.exit(str(error))
