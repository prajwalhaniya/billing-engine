import type { ValueTransformer } from "typeorm";

export const bigintAsNumber: ValueTransformer = {
    to: (amount: number) => amount,
    from: (storedAmount: string | null) => (storedAmount === null ? null : Number(storedAmount)),
};
