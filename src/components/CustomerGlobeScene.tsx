"use client";
// Adapted from Aceternity UI's globe registry (three-globe + React Three Fiber).
// Real customer points and assigned-distributor sales arcs replace demo routes.
import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Color, Group, MeshPhongMaterial } from "three";
import ThreeGlobe from "three-globe";
import countries from "@/lib/globe-countries.json";
import type { GlobeSnapshot, GlobePoint } from "@/lib/globe-types";
const colorOf = (p: GlobePoint) => p.kind === "superStockist" ? "#fbbf24" : p.kind === "distributor" ? "#34d399" : p.revenue > 0 ? "#c4b5fd" : "#60a5fa";
function Globe({ data }: { data: GlobeSnapshot }) {
  const group = useRef<Group>(null);
  const [globe, setGlobe] = useState<ThreeGlobe | null>(null);
  useEffect(() => {
    const g = new ThreeGlobe({ animateIn: false })
      .hexPolygonsData(countries.features)
      .hexPolygonResolution(3).hexPolygonMargin(0.65)
      .hexPolygonColor(() => "#8974c5")
      .showAtmosphere(true).atmosphereColor("#9b87f5").atmosphereAltitude(0.16);
    const material = g.globeMaterial() as MeshPhongMaterial;
    material.color = new Color("#100c27"); material.emissive = new Color("#20103c"); material.emissiveIntensity = 0.4; material.shininess = 0.8;
    // Orient India toward the camera before auto-rotation.
    g.rotation.y = -1.4;
    group.current?.add(g); setGlobe(g);
    return () => { group.current?.remove(g); g._destructor(); };
  }, []);
  useEffect(() => {
    if (!globe) return;
    const max = Math.max(1, ...data.points.map(p => p.revenue));
    globe.pointsData(data.points).pointLat("lat").pointLng("lng")
      .pointColor(d => colorOf(d as GlobePoint)).pointAltitude(0.025)
      .pointRadius(d => 0.3 + 0.8 * Math.sqrt((d as GlobePoint).revenue / max));
    globe.ringsData(data.points).ringLat("lat").ringLng("lng")
      .ringColor((d: object) => colorOf(d as GlobePoint)).ringMaxRadius(2.6)
      .ringPropagationSpeed(1.1).ringRepeatPeriod(1800);
    globe.arcsData(data.arcs).arcStartLat("startLat").arcStartLng("startLng")
      .arcEndLat("endLat").arcEndLng("endLng").arcColor(() => ["#34d399", "#c4b5fd"])
      .arcAltitudeAutoScale(0.4).arcStroke(0.35).arcDashLength(0.45)
      .arcDashGap(0.7).arcDashAnimateTime(2400);
  }, [data, globe]);
  return <group ref={group} />;
}
export default function CustomerGlobeScene({ data }: { data: GlobeSnapshot }) {
  return <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 300], fov: 48, near: 1, far: 1200 }} gl={{ alpha: true, antialias: true }}>
    <ambientLight intensity={1.6} />
    <directionalLight position={[-200, 150, 300]} intensity={2.5} color="#ddd6fe" />
    <pointLight position={[200, 100, 100]} intensity={60000} color="#60a5fa" />
    <Globe data={data} />
    <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={0.45} minPolarAngle={0.5} maxPolarAngle={2.6} />
  </Canvas>;
}
