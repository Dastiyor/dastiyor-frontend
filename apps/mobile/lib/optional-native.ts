/**
 * Native modules added after some builds in use. Current JavaScript reaches
 * those builds over the air, so ask whether the module exists before requiring
 * its package: a package that throws while loading is reported by Metro as a
 * fatal error, even inside try/catch.
 */
import { requireOptionalNativeModule } from 'expo';

export function hasNativeModule(name: string): boolean {
  try {
    return !!requireOptionalNativeModule(name);
  } catch {
    return false;
  }
}
