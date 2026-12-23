export const socialImage = {
  url: "https://kubojs.dev/assets/kubo-social.jpg",
  width: 1670,
  height: 942,
  type: "image/jpeg",
  alt: "kubojs — CLI para projetos TypeScript type-safe",
};

export function socialMetadata(title: string, description: string) {
  return {
    card: "summary_large_image" as const,
    title,
    description,
    images: [socialImage.url],
  };
}
