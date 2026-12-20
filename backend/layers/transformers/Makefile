# Capa para el embedder: solo lo que corre en Lambda arm64 (unos 50 MB en vez de 450).
# --ignore-scripts: los binarios de onnxruntime ya vienen en el paquete; el script de instalación busca CUDA.
build-TransformersLayer:
	mkdir -p "$(ARTIFACTS_DIR)/nodejs"
	cp package.json package-lock.json "$(ARTIFACTS_DIR)/nodejs/"
	cd "$(ARTIFACTS_DIR)/nodejs" && npm ci --omit=dev --ignore-scripts --os=linux --cpu=arm64 --libc=glibc
	rm -rf "$(ARTIFACTS_DIR)/nodejs/node_modules/onnxruntime-web"
	find "$(ARTIFACTS_DIR)/nodejs/node_modules/onnxruntime-node/bin" -mindepth 2 -maxdepth 2 -type d ! -path '*/linux' -exec rm -rf {} +
	find "$(ARTIFACTS_DIR)/nodejs/node_modules/onnxruntime-node/bin" -mindepth 3 -maxdepth 3 -type d ! -path '*/linux/arm64' -exec rm -rf {} +
	du -sh "$(ARTIFACTS_DIR)/nodejs/node_modules"
