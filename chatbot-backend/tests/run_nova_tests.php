<?php
require __DIR__ . '/../vendor/autoload.php';

use Tests\Unit\NovaServicesTest;

$test = new NovaServicesTest('NovaServicesTest');
$methods = array_filter(get_class_methods($test), fn($m) => str_starts_with($m, 'test_'));

$passed = 0;
$failed = 0;

foreach ($methods as $method) {
    try {
        $test->$method();
        echo "[PASS] {$method}\n";
        $passed++;
    } catch (Throwable $e) {
        echo "[FAIL] {$method}: {$e->getMessage()}\n";
        $failed++;
    }
}

echo "\nSummary: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);
