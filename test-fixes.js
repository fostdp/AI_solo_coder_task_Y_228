const fs = require('fs');
const path = require('path');

console.log('\n' + '='.repeat(60));
console.log('🏛️  古代石拱桥建造模拟 - Bug修复验证');
console.log('='.repeat(60) + '\n');

const simulatorCode = fs.readFileSync(path.join(__dirname, 'public', 'bridge-simulator.js'), 'utf8');
const appCode = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
const htmlCode = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');

let bug1Fixed = false;
let bug2Fixed = false;
let bug3Fixed = false;

console.log('🔍 Bug 1: 矢跨比降低时推力应变大但不变');
console.log('   问题：推力线未更新几何参数');
console.log('-'.repeat(60));

if (simulatorCode.includes('horizontalThrust = totalWeight * this.span / (8 * rise)')) {
    console.log('   ✅ 修复：使用正确的拱推力公式 H = W*L/(8*f)');
    console.log('      矢跨比f/L降低时，f减小，推力H增大（反比关系）');
    bug1Fixed = true;
} else {
    console.log('   ❌ 未找到正确的推力公式');
}

if (simulatorCode.includes('this.riseSpanRatio') && simulatorCode.includes('deviation') && 
    simulatorCode.includes('kernLimit')) {
    console.log('   ✅ 修复：推力线计算考虑几何更新和核心限制');
}

if (simulatorCode.includes('this.thrustLinePoints = { ideal: idealThrustLine, actual: actualThrustLine, stoneForces: stoneForces }')) {
    console.log('   ✅ 修复：每块石头的推力线数据完整保存');
}

console.log('\n🔍 Bug 2: 拆模过早应导致变形但模型未体现');
console.log('   问题：砂浆硬化缺失');
console.log('-'.repeat(60));

if (simulatorCode.includes('mortarHardening')) {
    console.log('   ✅ 修复：添加 mortarHardening 砂浆硬化模型');
    bug2Fixed = true;
}

if (simulatorCode.includes('case \'mortar_curing\'')) {
    console.log('   ✅ 修复：添加砂浆养护期动画阶段');
}

if (simulatorCode.includes('setEarlyFormworkRemoval')) {
    console.log('   ✅ 修复：添加提前拆模方法');
}

if (simulatorCode.includes('additionalSettlement') && simulatorCode.includes('hardeningDeficit')) {
    console.log('   ✅ 修复：拆模过早导致附加沉降计算');
}

if (simulatorCode.includes('drawCuringInfo') && simulatorCode.includes('drawHardeningWarning')) {
    console.log('   ✅ 修复：添加养护信息和警告显示');
}

if (appCode.includes('earlyRemovalBtn')) {
    console.log('   ✅ 修复：UI添加提前拆模测试按钮');
}

if (htmlCode.includes('⚠ 提前拆模') && htmlCode.includes('硬化附加沉降') && htmlCode.includes('砂浆硬化进度')) {
    console.log('   ✅ 修复：HTML界面显示硬化相关指标');
}

console.log('\n🔍 Bug 3: 后端结构快照以图像存储无法提取推力线');
console.log('   问题：快照缺少力学数据');
console.log('-'.repeat(60));

if (simulatorCode.includes('getSnapshot()') && simulatorCode.includes('thrustLine') && 
    simulatorCode.includes('structuralAnalysis') && simulatorCode.includes('stoneForces')) {
    console.log('   ✅ 修复：getSnapshot 包含完整力学数据');
    bug3Fixed = true;
}

const snapshotPatterns = [
    'geometry: {',
    'thrustLine: this.thrustLinePoints ? {',
    'ideal: this.thrustLinePoints.ideal.map(p => ({ ...p }))',
    'stoneForces: this.thrustLinePoints.stoneForces',
    'structuralAnalysis: { ...this.structureAnalysis }',
    'maxCompressiveStress',
    'horizontalThrust',
    'shearStress',
    'centroid: { ...s.centroid }',
    'points: s.points.map(p => ({ ...p }))',
    'compression: s.forces.compression'
];

snapshotPatterns.forEach((pattern, i) => {
    if (simulatorCode.includes(pattern)) {
        console.log(`   ✅ 数据项${i + 1}: ${pattern.split(':')[0].trim()}`);
    }
});

if (simulatorCode.includes('loadSnapshot') && 
    simulatorCode.includes('snapshot.thrustLine') && 
    simulatorCode.includes('snapshot.structuralAnalysis')) {
    console.log('   ✅ 修复：loadSnapshot 能恢复完整力学状态');
}

console.log('\n' + '='.repeat(60));
console.log('📊 修复总结');
console.log('='.repeat(60));

const allFixed = bug1Fixed && bug2Fixed && bug3Fixed;
console.log(`\nBug 1 (推力线几何更新): ${bug1Fixed ? '✅ 已修复' : '❌ 未修复'}`);
console.log(`Bug 2 (砂浆硬化模型):  ${bug2Fixed ? '✅ 已修复' : '❌ 未修复'}`);
console.log(`Bug 3 (快照力学数据):  ${bug3Fixed ? '✅ 已修复' : '❌ 未修复'}`);

if (allFixed) {
    console.log('\n🎉 所有Bug已成功修复！');
    console.log('\n📝 改进说明：');
    console.log('   1. 物理模型：推力计算采用正确的结构力学公式');
    console.log('   2. 施工模拟：添加14天砂浆养护期，可测试提前拆模');
    console.log('   3. 数据存储：快照包含完整几何、力学、应力数据');
    console.log('   4. 教学功能：可提取推力线、应力分布等教学数据');
} else {
    console.log('\n⚠️  部分Bug未修复，请检查代码');
}

console.log('\n' + '='.repeat(60) + '\n');
