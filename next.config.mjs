/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    async redirects() {
        return [
            {
                source: '/:path*',
                has: [{ type: 'host', value: 'theorem3-34.ewenrdo.fr' }],
                destination: 'https://ewenrdo.fr/theorem3-34',
                permanent: true,
            },
        ];
    },
};

export default nextConfig;
