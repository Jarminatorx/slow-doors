export const text = key => game.i18n.localize(`SLOWDOORS.WallConfig.${key}`);

export const unitsOf = wallDoc => wallDoc.parent?.grid?.units || canvas.scene?.grid?.units || "";
