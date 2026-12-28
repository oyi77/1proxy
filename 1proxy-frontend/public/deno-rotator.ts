#!/usr/bin/env -S deno run --allow-net --allow-env
// deno-rotator.ts — Local HTTP proxy that rotates through 1proxy API proxies.
// Usage: deno run --allow-net --allow-env deno-rotator.ts --port 8080 --country US --protocol http

const API_BASE = Deno.env.get("API_BASE") ?? "http://localhost:8000";

function parseArgs() {
    const args: Record<string, string | boolean> = {};
    const argv = Deno.args;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg.startsWith("--")) {
            const key = arg.slice(2);
            const value = argv[i + 1];
            if (value !== undefined && !value.startsWith("--")) {
                args[key] = value;
                i++;
            } else {
                args[key] = true;
            }
        }
    }
    return args;
}

async function getProxy(apiUrl: string, filters: Record<string, string>) {
    const params = new URLSearchParams();
    if (filters.protocol) params.append("protocol", filters.protocol);
    if (filters.country) params.append("country_code", filters.country);
    if (filters.anonymity) params.append("anonymity", filters.anonymity);
    if (filters.quality) params.append("min_quality", filters.quality);
    if (filters.maxLatency) params.append("max_latency", filters.maxLatency);

    const url = `${apiUrl}/api/v1/proxies/random${
        params.toString() ? `?${params.toString()}` : ""
    }`;

    try {
        const res = await fetch(url);
        if (res.status !== 200) return null;
        return (await res.json()) as {
            ip?: string;
            port?: number;
            protocol?: string;
            quality_score?: number;
            anonymity?: string;
        } | null;
    } catch {
        return null;
    }
}

function startServer(
    port: number,
    filters: Record<string, string>,
    apiUrl: string,
) {
    const server = Deno.listen({ port, hostname: "0.0.0.0" });
    console.log(`\x1b[35m%s\x1b[0m`, `
   __
  /  |
 _$$ |_    ______    ______   __    __
/ $$   |  /      \\  /      \\ /  |  /  |
$$$$$$/  /$$$$$$  |/$$$$$$  |$$ |  $$ |
  $$ | __$$ |  $$/ $$ |  $$ |$$ |  $$ |
  $$ |/  |$$ |     $$ \\__$$ |$$ \\__$$ |
  $$  $$/ $$ |     $$    $$/ $$    $$ |
   $$$$/  $$/       $$$$$$/   $$$$$$$ |
                             /  \\__$$ |
                             $$    $$/
                              $$$$$$/
        `);
    console.log(`✅ Local Rotator running on port ${port}`);
    console.log(`📡 API: ${apiUrl}`);
    console.log(`🎯 Filters: ${JSON.stringify(filters)}`);
    console.log(`📝 Usage: deno run --allow-net --allow-env deno-rotator.ts --port 8080 --country US`);

    (async () => {
        for await (const conn of server) {
            (async () => {
                const proxyInfo = await getProxy(apiUrl, filters);
                if (!proxyInfo?.ip || !proxyInfo.port) {
                    conn.close();
                    return;
                }

                console.log(
                    `Tunneling via ${proxyInfo.protocol ?? "http"}://${proxyInfo.ip}:${proxyInfo.port}`,
                );

                try {
                    const remote = await Deno.connect({
                        port: proxyInfo.port,
                        hostname: proxyInfo.ip,
                    });

                    await Promise.all([
                        conn.readable.pipeTo(remote.writable),
                        remote.readable.pipeTo(conn.writable),
                    ]);
                } catch {
                    conn.close();
                }
            })();
        }
    })();
}

const args = parseArgs();
const filters: Record<string, string> = {};
if (args.protocol) filters.protocol = args.protocol as string;
if (args.country) filters.country = args.country as string;
if (args.anonymity) filters.anonymity = args.anonymity as string;
if (args.quality) filters.quality = args.quality as string;
if (args.maxLatency) filters.maxLatency = args.maxLatency as string;

const port = (args.port as string | undefined)
    ? Number(args.port)
    : 8080;
const apiUrl = (args.api as string | undefined) ?? API_BASE;

startServer(port, filters, apiUrl);
