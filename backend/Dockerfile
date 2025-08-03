# Dockerfile

FROM python:3.11-slim

WORKDIR /app

# نصب وابستگی‌های لازم برای اجرای Chromium
RUN apt-get update && apt-get install -y --no-install-recommends \
    wget \
    unzip \
    gnupg2 \
    ca-certificates \
    fonts-liberation \
    libnss3 \
    libx11-xcb1 \
    libxcomposite1 \
    libxcursor1 \
    libxdamage1 \
    libxi6 \
    libxtst6 \
    libxrandr2 \
    libasound2 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libgbm1 \
    libpangocairo-1.0-0 \
    libpango-1.0-0 \
    libxss1 \
    xdg-utils \
    libxkbcommon0\
    curl \
    && rm -rf /var/lib/apt/lists/*

# نصب Playwright
RUN pip install --upgrade pip && \
    pip install playwright && \
    playwright install chromium

# نصب سایر پکیج‌های پایتون
COPY requirements.txt /app/
RUN pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple

# کپی پروژه
COPY . /app/

EXPOSE 8000

CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
