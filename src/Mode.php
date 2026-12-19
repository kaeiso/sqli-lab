<?php

declare(strict_types=1);

namespace SqliLab;

enum Mode: string
{
    case INSECURE = 'insecure';
    case SECURE = 'secure';
}
