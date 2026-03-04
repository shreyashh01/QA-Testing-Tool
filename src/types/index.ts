export type AuthType = 'none' | 'credentials' | 'token' | 'cookie';

export interface AuthConfig {
    type: AuthType;
    data?: {
        username?: string;
        password?: string;
        token?: string;
        cookieName?: string;
        cookieValue?: string;
    };
}

export interface Project {
    id: string;
    name: string;
    baseUrl: string;
    endpoints: string[];
    auth: AuthConfig;
}
