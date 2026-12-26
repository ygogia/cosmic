FROM node@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
ENV LD_LIBRARY_PATH=/opt/llama
USER 65534:65534
ENTRYPOINT ["/opt/llama/llama-completion", "--offline", "-m", "/model.gguf", "-ngl", "0", "-c", "1024", "-t", "4", "--no-display-prompt", "--no-conversation", "--temp", "0", "-n", "12"]
