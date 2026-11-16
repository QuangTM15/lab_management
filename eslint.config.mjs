import js from "@eslint/js";

export default [
  { ignores: ["apps/**", "node_modules/**", ".npm-cache/**"] },
  js.configs.recommended,
  {
    files: ["tests/**/*.mjs", "eslint.config.mjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        AbortSignal: "readonly",
        URL: "readonly",
        fetch: "readonly",
        process: "readonly",
      },
    },
  },
];
