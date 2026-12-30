export const plain = (p) => {
	if (/^[^\\/:]{2,}:(?!\/\/)/.test(p)) throw new Error("use a path without a local: or machine prefix");
	if (process.platform !== "win32") return p;
	return p?.replace(/^\/(?:(?:cygdrive|mnt)\/)?([a-z])(?::[\\/]|:?$|\/)/i, "$1:/");
};
