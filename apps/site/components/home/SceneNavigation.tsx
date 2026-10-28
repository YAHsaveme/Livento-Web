"use client";

import { useEffect, useState } from "react";

const scenes = [
  { id: "khoanh-khac", label: "Mở đầu" },
  { id: "the-gioi-thuong-mai", label: "Thương mại" },
  { id: "san-khau-ai", label: "Người dẫn AI" },
  { id: "quy-trinh", label: "Quy trình" },
  { id: "bang-gia", label: "Bảng giá" },
  { id: "kien-thuc", label: "Kiến thức" },
  { id: "bat-dau", label: "Bắt đầu" },
] as const;

export function SceneNavigation() {
  const [active, setActive] = useState<(typeof scenes)[number]["id"]>(scenes[0].id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) setActive(visible.target.id as (typeof scenes)[number]["id"]);
      },
      { rootMargin: "-28% 0px -56%", threshold: [0.08, 0.3, 0.62] },
    );

    for (const scene of scenes) {
      const node = document.getElementById(scene.id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <nav className="scene-navigation" aria-label="Các cảnh trên trang chủ">
      <ol>
        {scenes.map((scene, index) => (
          <li key={scene.id}>
            <a
              href={`#${scene.id}`}
              aria-label={`${String(index + 1).padStart(2, "0")}. ${scene.label}`}
              aria-current={active === scene.id ? "location" : undefined}
            >
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{scene.label}</strong>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
