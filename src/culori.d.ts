declare module "culori" {

    export interface CuloriColor {
        mode: string;
        alpha?: number;
        l?: number;
        c?: number;
        h?: number;
        r?: number;
        g?: number;
        b?: number;
    }

    export function parse(color: string): CuloriColor | undefined;

    export function converter(mode: string):
        (color: CuloriColor | string) => CuloriColor | undefined;

    export function formatHex(color: CuloriColor): string;

    export function formatHex8(color: CuloriColor): string;
}
