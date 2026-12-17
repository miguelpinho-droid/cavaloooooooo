import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { createCarModel } from "./carModel";
import type { CarBuild } from "./types";

/** Downloads the assembled vehicle as a GLB with independently named mesh nodes. */
export async function exportCarGlb(build: CarBuild): Promise<void> {
  const model = createCarModel(build, { plate: "DRIFT KING" });
  model.root.name = "Nissan_GT-R_R35_DRIFT_KING_Assembly";
  model.root.updateMatrixWorld(true);
  try {
    const exporter = new GLTFExporter();
    const data = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(model.root, (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error("GLB export returned JSON rather than binary data"));
      }, reject, { binary: true, onlyVisible: true });
    });
    const url = URL.createObjectURL(new Blob([data], { type: "model/gltf-binary" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "drift-king-gtr-r35.glb";
    link.click();
    URL.revokeObjectURL(url);
  } finally {
    model.dispose();
  }
}
