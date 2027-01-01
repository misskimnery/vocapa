import type { NextConfig } from "next";

const config: NextConfig = {
  // 글자 인식은 CPU판만 쓴다. 기본판은 내려받는 파일이 두 배다.
  turbopack: { resolveAlias: { "onnxruntime-web": "onnxruntime-web/wasm" } },
  async headers() {
    return [
      {
        // 이 두 헤더가 있어야 글자 인식이 CPU 코어를 여러 개 쓸 수 있다.
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      },
      { source: "/ocr/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
    ];
  },
};

export default config;
