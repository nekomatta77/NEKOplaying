export type DormAssetKey =
  | 'floor_corridor'
  | 'floor_room'
  | 'wall'
  | 'bed'
  | 'door'
  | 'turret_base'
  | 'turret_gun'
  | 'ghost'
  | 'survivor';

const ASSET_KEYS: readonly DormAssetKey[] = [
  'floor_corridor',
  'floor_room',
  'wall',
  'bed',
  'door',
  'turret_base',
  'turret_gun',
  'ghost',
  'survivor',
];

const loadedImages: Partial<Record<DormAssetKey, HTMLImageElement>> = {};
let preloaded = false;

/**
 * Автоматически подхватывает опциональные PNG-спрайты из public/assets/haunted-dorm/*.png.
 * Если файла нет — игра бесшовно использует встроенную мультяшную графику без ошибок.
 */
export function preloadDormAssets(): void {
  if (preloaded || typeof window === 'undefined') return;
  preloaded = true;

  ASSET_KEYS.forEach((key) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        loadedImages[key] = img;
      }
    };
    img.onerror = () => {
      // Отсутствующий опциональный ассет просто игнорируется
    };
    img.src = `/assets/haunted-dorm/${key}.png`;
  });
}

export function getDormAsset(key: DormAssetKey): HTMLImageElement | null {
  return loadedImages[key] ?? null;
}