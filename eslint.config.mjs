import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "dist/**", "src/generated/**", "docs/**", "next-env.d.ts"] },
  ...nextVitals,
  ...nextTypescript,
  {
    // Saf iş kuralları arayüz, veritabanı ve sağlayıcı kodundan bağımsız kalır.
    files: ["src/domain/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["react*", "next*", "pg", "nodemailer", "@prisma/*", "@/generated/*", "@/server/*", "@/integrations/*"] },
      ],
    },
  },
  { rules: { "@typescript-eslint/no-unused-vars": ["warn", { ignoreRestSiblings: true }] } },
];

export default config;
