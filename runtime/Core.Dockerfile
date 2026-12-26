FROM node@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6
WORKDIR /cosmic
COPY package.json package-lock.json ./
COPY node_modules/yaml ./node_modules/yaml
COPY src ./src
COPY runtime/route.ts runtime/openclaw.ts ./runtime/
COPY adapters/vault ./adapters/vault
COPY examples/vault.ts examples/vault-sample.ts examples/household.ts ./examples/
USER 65534:65534
ENTRYPOINT ["node","--permission","--allow-fs-read=/cosmic","--allow-fs-read=/vault","examples/vault.ts"]
