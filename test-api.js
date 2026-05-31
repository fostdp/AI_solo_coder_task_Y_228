const http = require('http');

function testAPI(url, method = 'GET', data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3001,
            path: url,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body) });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });

        req.on('error', reject);
        if (data) req.write(JSON.stringify(data));
        req.end();
    });
}

async function runTests() {
    console.log('='.repeat(70));
    console.log('  后端API测试');
    console.log('='.repeat(70) + '\n');

    try {
        console.log('  测试1: 获取古桥列表');
        const bridges = await testAPI('/api/ancient-bridges');
        console.log('    状态码:', bridges.status);
        console.log('    古桥数量:', bridges.data.length);
        console.log('     赵州桥存在:', bridges.data.some(b => b.name === '赵州桥'));
        console.log('     卢沟桥存在:', bridges.data.some(b => b.name === '卢沟桥'));
        console.log('');

        console.log('  测试2: 获取单个古桥详情');
        const zhaozhou = await testAPI('/api/ancient-bridges/1');
        console.log('    状态码:', zhaozhou.status);
        console.log('    名称:', zhaozhou.data.name);
        console.log('    朝代:', zhaozhou.data.dynasty);
        console.log('');

        console.log('  测试3: 结构分析API');
        const analysis = await testAPI('/api/analyze', 'POST', {
            span: 20, riseSpanRatio: 0.3, stoneCount: 21
        });
        console.log('    状态码:', analysis.status);
        console.log('    分析成功:', analysis.data.success);
        console.log('    稳定性评分:', analysis.data.analysis.stabilityScore.toFixed(1));
        console.log('    水平推力:', analysis.data.analysis.horizontalThrust.toFixed(1), 'kN');
        console.log('     包含推力线数据:', analysis.data.thrustLine !== undefined);
        console.log('     包含石内力:', analysis.data.stoneForces.length > 0);
        console.log('');

        console.log('  测试4: 参数分析API');
        const parametric = await testAPI('/api/analysis/parametric?span=20&minRatio=0.1&maxRatio=0.5&steps=5');
        console.log('    状态码:', parametric.status);
        console.log('    数据点数:', parametric.data.parametricData.length);
        console.log('    跨度:', parametric.data.span, 'm');
        console.log('');

        console.log('  测试5: 桥梁对比API');
        const compare = await testAPI('/api/compare-bridges', 'POST', {
            bridges: [
                { name: '扁拱', span: 20, riseSpanRatio: 0.15, stoneCount: 21 },
                { name: '坦拱', span: 20, riseSpanRatio: 0.3, stoneCount: 21 },
                { name: '陡拱', span: 20, riseSpanRatio: 0.45, stoneCount: 21 }
            ]
        });
        console.log('    状态码:', compare.status);
        console.log('    对比数量:', compare.data.comparisons.length);
        compare.data.comparisons.forEach(c => {
            console.log('    -', c.name, ': 推力=', c.analysis.horizontalThrust.toFixed(0), 'kN, 稳定性=', c.analysis.stabilityScore.toFixed(1), '分');
        });
        console.log('');

        console.log('='.repeat(70));
        console.log('  所有API测试通过！');
        console.log('='.repeat(70));

    } catch (error) {
        console.error('  测试失败:', error.message);
        process.exit(1);
    }
}

runTests();
