declare module 'occt-import-js' {
  interface OcctMesh {
    name: string;
    attributes: { position: { array: number[] } };
    index: { array: number[] };
  }
  interface OcctResult {
    success: boolean;
    meshes: OcctMesh[];
  }
  export interface Occt {
    ReadStepFile(content: Uint8Array, params: object | null): OcctResult;
  }
  const init: (module?: { locateFile?: (path: string) => string }) => Promise<Occt>;
  export default init;
}
