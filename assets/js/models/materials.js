import * as THREE from 'three';

/** Material presets shared by every product model. */
export const mat = {
    glass(color = '#ffffff', opacity = 0.32) {
        return new THREE.MeshPhysicalMaterial({
            color,
            roughness: 0.04,
            metalness: 0,
            transparent: true,
            opacity,
            clearcoat: 1,
            clearcoatRoughness: 0.03,
            ior: 1.5,
            specularIntensity: 1,
            envMapIntensity: 1.6,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
    },
    liquid(color, opacity = 0.9) {
        return new THREE.MeshPhysicalMaterial({
            color,
            roughness: 0.12,
            transparent: opacity < 1,
            opacity,
            clearcoat: 0.6,
            envMapIntensity: 0.8,
        });
    },
    frosted(color) {
        return new THREE.MeshPhysicalMaterial({
            color,
            roughness: 0.42,
            metalness: 0,
            clearcoat: 0.7,
            clearcoatRoughness: 0.25,
            sheen: 0.4,
            sheenColor: new THREE.Color('#ffffff'),
            envMapIntensity: 1,
        });
    },
    plastic(color, roughness = 0.35) {
        return new THREE.MeshPhysicalMaterial({
            color,
            roughness,
            clearcoat: 0.5,
            clearcoatRoughness: 0.3,
            envMapIntensity: 0.9,
        });
    },
    metal(color = '#d9b37a', roughness = 0.22) {
        return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, envMapIntensity: 1.3 });
    },
    rubber(color) {
        return new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') });
    },
    printed(map, opts = {}) {
        return new THREE.MeshPhysicalMaterial({
            map,
            transparent: true,
            roughness: 0.45,
            clearcoat: 0.3,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            ...opts,
        });
    },
};
