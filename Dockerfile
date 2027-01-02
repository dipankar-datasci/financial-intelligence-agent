# ==========================================
# Financial Intelligence Agent
# Python CPU runtime
# ==========================================

FROM python:3.11-slim-bookworm

# ------------------------------------------
# Runtime configuration
# ------------------------------------------

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONPATH=/app \
    TOKENIZERS_PARALLELISM=false \
    OMP_NUM_THREADS=2 \
    MKL_NUM_THREADS=2 \
    HF_HOME=/opt/huggingface \
    CHROMA_PERSIST_DIR=/app/data/chroma_db

WORKDIR /app

# ------------------------------------------
# System dependencies
# ------------------------------------------

RUN apt-get update && apt-get install -y \
    --no-install-recommends \
    ca-certificates \
    libgomp1 \
    libstdc++6 \
    && rm -rf /var/lib/apt/lists/*

# ------------------------------------------
# Non-root application user
# ------------------------------------------

RUN groupadd --system app \
    && useradd --system \
        --gid app \
        --create-home app \
    && mkdir -p /opt/huggingface /app/data \
    && chown -R app:app /app /opt/huggingface

# ------------------------------------------
# Python dependencies
# ------------------------------------------

COPY requirements.txt .

RUN python -m pip install --no-cache-dir \
    -r requirements.txt \
    && python -m pip check

# ------------------------------------------
# Pre-download retrieval models
# ------------------------------------------
# This prevents repeated downloads when
# the containers start.

USER app

RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2', device='cpu')"

RUN python -c "from sentence_transformers import CrossEncoder; CrossEncoder('cross-encoder/ms-marco-MiniLM-L-6-v2', device='cpu')"

# ------------------------------------------
# Application source code
# ------------------------------------------

COPY --chown=app:app agent/ ./agent/
COPY --chown=app:app api/ ./api/
COPY --chown=app:app ingestion/ ./ingestion/
COPY --chown=app:app retrieval/ ./retrieval/
COPY --chown=app:app mcp_server/ ./mcp_server/
COPY --chown=app:app eval/ ./eval/

# ------------------------------------------
# Existing financial research databases
# ------------------------------------------

COPY --chown=app:app data/chroma_db/ ./data/chroma_db/
COPY --chown=app:app data/facts.sqlite ./data/facts.sqlite
COPY --chown=app:app data/bm25_index.pkl ./data/bm25_index.pkl

# ------------------------------------------
# Runtime model configuration
# ------------------------------------------

ENV HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1

# ------------------------------------------
# Application ports
# ------------------------------------------

EXPOSE 8000 8001

# ------------------------------------------
# Default service: FastAPI
# MCP overrides this command in Compose.
# ------------------------------------------

CMD ["python", "-m", "uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8001"]