// Wavefront OBJ в массивы World3D.createGeometry. Своего загрузчика у Phaser нет.

export type ObjBounds = {
  min: [number, number, number];
  max: [number, number, number];
};

export type ObjGeometry = {
  vertices: number[];
  uvs: number[];
  indices: number[];
  normals?: number[];
  bounds: ObjBounds;
};

// Индекс OBJ считается с 1. Отрицательный отсчитывает от конца списка.
function resolve(value: string, count: number): number {
  const index = Number.parseInt(value, 10);
  return index < 0 ? count + index : index - 1;
}

export function parseObj(text: string): ObjGeometry {
  const positions: number[] = [];
  const texCoords: number[] = [];
  const fileNormals: number[] = [];
  const vertices: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const corners = new Map<string, number>();
  let hasNormals = true;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  const getCorner = (corner: string): number => {
    const cached = corners.get(corner);
    if (cached !== undefined) {
      return cached;
    }
    const parts = corner.split('/');
    const p = resolve(parts[0], positions.length / 3) * 3;
    const x = positions[p];
    const y = positions[p + 1];
    const z = positions[p + 2];
    vertices.push(x, y, z);
    if (x < min[0]) min[0] = x;
    if (y < min[1]) min[1] = y;
    if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x;
    if (y > max[1]) max[1] = y;
    if (z > max[2]) max[2] = z;
    if (parts[1]) {
      const t = resolve(parts[1], texCoords.length / 2) * 2;
      // В OBJ v растёт от низа картинки, в текстуре Phaser — от верха.
      uvs.push(texCoords[t], 1 - texCoords[t + 1]);
    } else {
      uvs.push(0, 0);
    }
    if (parts[2]) {
      const n = resolve(parts[2], fileNormals.length / 3) * 3;
      normals.push(fileNormals[n], fileNormals[n + 1], fileNormals[n + 2]);
    } else {
      hasNormals = false;
    }
    const index = vertices.length / 3 - 1;
    corners.set(corner, index);
    return index;
  };

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.length === 0 || line.startsWith('#')) {
      continue;
    }
    const parts = line.split(/\s+/);
    const tag = parts[0];
    if (tag === 'v') {
      positions.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (tag === 'vt') {
      texCoords.push(Number(parts[1]), Number(parts[2]));
    } else if (tag === 'vn') {
      fileNormals.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (tag === 'f') {
      const face = parts.slice(1).map(getCorner);
      for (let i = 1; i < face.length - 1; i++) {
        indices.push(face[0], face[i], face[i + 1]);
      }
    }
  }

  return {
    vertices,
    uvs,
    indices,
    normals: hasNormals && normals.length === vertices.length ? normals : undefined,
    bounds: { min, max },
  };
}
