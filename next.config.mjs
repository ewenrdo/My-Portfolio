/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    async redirects() {
        return [
            {
                source: '/',
                has: [
                    {
                        type: 'host',
                        value: 'edt.ewenrdo.fr',
                    },
                ],
                destination: 'https://www.ewenrdo.fr/timetable',
                permanent: false,
            },
        ];
    },
};

export default nextConfig;
