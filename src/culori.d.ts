declare module "culori" {

    export interface CuloriColor {
        mode: string;
        alpha?: number;
        [channel: string]: number | string | undefined;
    }

    export function parse(color: string): CuloriColor | undefined;

    export function converter(mode: string):
        (color: CuloriColor | string) => CuloriColor | undefined;

    export function formatHex(color: CuloriColor): string;
}

