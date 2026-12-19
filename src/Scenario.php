<?php

declare(strict_types=1);

namespace SqliLab;

enum Scenario: string
{
    case AUTH = 'auth';
    case NUMERIC = 'numeric';
    case UNION = 'union';
    case ERRORS = 'errors';
    case BLIND_BOOL = 'blind_bool';
    case BLIND_TIME = 'blind_time';
    case ORDER_BY = 'order_by';
    case AUTHORIZATION = 'authorization';
}
