# Third-party notices

The framework's [MIT license](LICENSE) covers the original Studio code and assets to the extent the author holds those rights. Third-party materials retain their own terms.

## Included source and generated files

- Mirage includes [Three.js](https://github.com/mrdoob/three.js) r187 in `sites/studio-brain/factory/src/vendor/three.core.js` and in the compiled `public/kitchen/mirage.js` bundle. Keep the accompanying [Three.js MIT notice](sites/studio-brain/factory/src/vendor/LICENSE) with redistributions.
- The standalone world compiler uses the version of Three.js pinned in [its lockfile](Studio/worlds/package-lock.json). The compiler embeds that version’s MIT notice in its offline HTML output.
- The standalone engine includes WebP conversions of [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), [White Plaster 02](https://polyhaven.com/a/white_plaster_02), [Smooth Concrete Floor](https://polyhaven.com/a/smooth_concrete_floor) and [Lago d’Isola](https://polyhaven.com/a/lago_disola) in `Studio/worlds/surfaces/`. Poly Haven provides these assets under [CC0](https://polyhaven.com/license).
- The remaining limestone texture is from the original Studio material library. The Mirage sky, mineral and upholstery atlases include AI-generated artwork. Lighting maps are rendered from the scene by the included baker. The setup image is a capture of Mirage.

## Installed dependencies

The dashboard bundle is built locally. Its components include React, React DOM and Scheduler (MIT), UI SDK Core and React (Apache-2.0), and Lucide React (ISC with MIT notices for certain original icons). The local tooling uses esbuild (MIT), Playwright (Apache-2.0) and YAML (ISC). Check the [Studio lockfile](Studio/package-lock.json) for pinned versions. When distributing a built application, include the applicable dependency licenses and notices from the installed packages.
