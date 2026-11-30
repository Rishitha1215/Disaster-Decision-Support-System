FROM python:3.11-slim

# Install Node.js 22 for the Express gateway and Vite production build
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python FastAPI, Qiskit, Scikit-learn, and NetworkX dependencies
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Install Node.js dependencies
COPY package.json ./
RUN npm install

# Copy full DSSAP project source
COPY . .

# Generate synthetic datasets and build production React frontend
RUN python3 scripts/generate_datasets.py && npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "run", "start"]
