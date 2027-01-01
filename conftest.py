import os
import sys

# Ensure project packages are importable during testing
sys.path.insert(0, os.path.dirname(__file__))

# Disable external tracing during tests
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

# Prevent real LLM verification calls during tests
os.environ["VERIFY_MODE"] = "off"