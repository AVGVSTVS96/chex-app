import type { NativeModule } from "expo";
import { requireNativeModule } from "expo";

declare class ComposerStoreModule extends NativeModule {
  readonly directory: string;
  read(): string | null;
  save(json: string): void;
  edit(json: string): Promise<void>;
}

export const ComposerStore = requireNativeModule<ComposerStoreModule>("ComposerStore");
