/**
 * Dictionary files kept on the device (Cache Storage). Their addresses end in a hash of the content
 * (dose-v3.json?h=…, dose.opus?v=…), so a changed file has a new address and is loaded again; the
 * version kept under the former address then goes. Without a connection it is better than nothing.
 */
const absolute = (url: string) => new URL(url, window.location.href);
const withoutHash = ({ origin, pathname }: URL) => origin + pathname;

/** Keeps a file in place of its former versions. */
export async function keep(cache: Cache, url: string, response: Response): Promise<void> {
    const versions = await cache.keys(url, { ignoreSearch: true });
    await cache.put(url, response);
    await Promise.all(versions.filter(request => request.url !== absolute(url).href).map(request => cache.delete(request)));
}

/** The same for many files at once, after they were kept one by one with `cache.put`. */
export async function forgetFormerVersions(cache: Cache, urls: string[]): Promise<void> {
    const current = new Map(urls.map(url => [withoutHash(absolute(url)), absolute(url).href]));
    const outdated = (await cache.keys()).filter(({ url }) => (current.get(withoutHash(new URL(url))) ?? url) !== url);
    await Promise.all(outdated.map(request => cache.delete(request)));
}

/** For when the current version cannot be loaded. */
export function anyVersion(cache: Cache, url: string): Promise<Response | undefined> {
    return cache.match(url, { ignoreSearch: true });
}
