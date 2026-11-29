/** Fonts are bundled by Metro and resolved through `expo-asset`. */
declare module '*.ttf' {
  const assetModuleId: number;
  export default assetModuleId;
}
