# Vercel entry point: every /admin request is routed here (see vercel.json).
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from admin_panel import create_app  # noqa: E402

app = create_app()
