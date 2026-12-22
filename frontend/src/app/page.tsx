"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Client-side redirect: the production site is a static export, which has no server to answer redirect().
export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);
  return null;
}
