import View from "./client";

// Static export: one placeholder page; the web server rewrites every real id to it (see src/lib/route-param.ts).
export function generateStaticParams() {
  return [{ key: "_" }];
}

export default function Page() {
  return <View />;
}
