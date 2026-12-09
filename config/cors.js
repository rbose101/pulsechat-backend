const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://localhost:5500").split(",");

const corsOptions = {
    origin: (origin, callback) => {
        // Allow requests with no origin (Flutter mobile, Postman) or listed web origins
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error("Not allowed by CORS"));
    },
};
export default corsOptions