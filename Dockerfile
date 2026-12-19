FROM php:8.5-apache

RUN docker-php-ext-install pdo_mysql

RUN apt-get update \
    && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer

WORKDIR /opt/sqli-lab

COPY composer.json composer.lock ./

RUN composer install \
    --no-dev \
    --no-interaction \
    --prefer-dist \
    --no-progress \
    --no-autoloader

COPY src/ /opt/sqli-lab/src/

RUN composer dump-autoload \
    --no-dev \
    --optimize

COPY config/php.ini /usr/local/etc/php/conf.d/99-sqli-lab.ini

COPY config/apache.conf /etc/apache2/sites-available/000-default.conf

COPY public/ /opt/sqli-lab/public/

RUN apache2ctl configtest

EXPOSE 80
