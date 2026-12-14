// The build's fingerprints (scripts/stamp-assets.mjs): each built page defines window.assetUrl, which adds `?v=<hash>` to a named asset's URL, and already stamps every fetch. Loads that do not fetch come through here: three's TextureLoader (an <img>) via the default manager, and Audio elements by calling assetUrl. The dev server has no table and answers every file fresh.
import THREE from '../three-instance.js'

if (import.meta.env.PROD && typeof window.assetUrl !== 'function') throw new Error('asset-stamps: this build has no asset stamps -- build with `npm run build`, which runs scripts/stamp-assets.mjs')

export const assetUrl = import.meta.env.PROD ? window.assetUrl : (url) => url

THREE.DefaultLoadingManager.setURLModifier(assetUrl)
