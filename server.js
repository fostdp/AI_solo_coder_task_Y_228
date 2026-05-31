const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const { BridgeGeometry, StructuralAnalysis } = require('./public/bridge-mechanics.js');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database('./bridge_snapshots.db', (err) => {
  if (err) {
    console.error('数据库连接错误:', err.message);
  } else {
    console.log('已连接到SQLite数据库');
    initDatabase();
  }
});

const famousAncientBridges = [
  {
    name: '赵州桥',
    dynasty: '隋代',
    builder: '李春',
    year: 605,
    location: '河北赵县',
    description: '世界上现存最古老的石拱桥，距今约1400年历史',
    span: 37.02,
    rise: 7.23,
    riseSpanRatio: 0.195,
    stoneCount: 28,
    archType: '空腹式',
    material: '花岗岩',
    funFact: '经历10次洪水、8次战乱仍安然无恙'
  },
  {
    name: '卢沟桥',
    dynasty: '金代',
    builder: '官方监造',
    year: 1192,
    location: '北京丰台',
    description: '北京现存最古老的石造联拱桥，因七七事变闻名',
    span: 21.35,
    rise: 4.5,
    riseSpanRatio: 0.211,
    stoneCount: 11,
    archType: '实腹式',
    material: '汉白玉',
    funFact: '桥上有485个形态各异的石狮子'
  },
  {
    name: '洛阳桥',
    dynasty: '宋代',
    builder: '蔡襄',
    year: 1059,
    location: '福建泉州',
    description: '中国古代跨海梁式石桥，古代四大名桥之一',
    span: 14.7,
    rise: 3.5,
    riseSpanRatio: 0.238,
    stoneCount: 7,
    archType: '梁式',
    material: '花岗岩',
    funFact: '首创"种蛎固基"法加固桥墩'
  },
  {
    name: '广济桥',
    dynasty: '宋代',
    builder: '曾江',
    year: 1171,
    location: '广东潮州',
    description: '中国四大古桥之一，世界上最早的启闭式桥梁',
    span: 18.5,
    rise: 4.2,
    riseSpanRatio: 0.227,
    stoneCount: 24,
    archType: '石梁桥',
    material: '麻石',
    funFact: '"十八梭船廿四洲"的独特格局'
  },
  {
    name: '宝带桥',
    dynasty: '唐代',
    builder: '王仲舒',
    year: 816,
    location: '江苏苏州',
    description: '中国现存最长的古代多孔石拱桥',
    span: 4.8,
    rise: 1.2,
    riseSpanRatio: 0.250,
    stoneCount: 53,
    archType: '联拱式',
    material: '青石',
    funFact: '桥孔多达53个，全长316.8米'
  },
  {
    name: '五亭桥',
    dynasty: '清代',
    builder: '扬州盐商',
    year: 1757,
    location: '江苏扬州',
    description: '瘦西湖标志性建筑，中国古代桥梁建筑艺术杰作',
    span: 7.5,
    rise: 1.8,
    riseSpanRatio: 0.240,
    stoneCount: 15,
    archType: '拱桥',
    material: '青石',
    funFact: '有15个桥洞，中秋之夜每洞各衔一月'
  }
];

function initDatabase() {
  db.run(`CREATE TABLE IF NOT EXISTS bridge_designs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    span REAL NOT NULL,
    rise REAL NOT NULL,
    riseSpanRatio REAL NOT NULL,
    stoneCount INTEGER NOT NULL,
    stabilityScore REAL,
    settlement REAL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS structure_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    designId INTEGER,
    snapshotData TEXT NOT NULL,
    step INTEGER,
    phase TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (designId) REFERENCES bridge_designs(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS ancient_bridges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    dynasty TEXT,
    builder TEXT,
    year INTEGER,
    location TEXT,
    description TEXT,
    span REAL,
    rise REAL,
    riseSpanRatio REAL,
    stoneCount INTEGER,
    archType TEXT,
    material TEXT,
    funFact TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, (err) => {
    if (!err) {
      db.get('SELECT COUNT(*) as count FROM ancient_bridges', (err, row) => {
        if (!err && row.count === 0) {
          insertAncientBridges();
        }
      });
    }
  });

  console.log('数据库表已初始化');
}

function insertAncientBridges() {
  const stmt = db.prepare(`INSERT INTO ancient_bridges 
    (name, dynasty, builder, year, location, description, 
     span, rise, riseSpanRatio, stoneCount, archType, material, funFact)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  famousAncientBridges.forEach(bridge => {
    stmt.run(
      bridge.name, bridge.dynasty, bridge.builder, bridge.year,
      bridge.location, bridge.description, bridge.span, bridge.rise,
      bridge.riseSpanRatio, bridge.stoneCount, bridge.archType,
      bridge.material, bridge.funFact
    );
  });

  stmt.finalize();
  console.log('已插入著名古桥数据');
}

app.get('/api/designs', (req, res) => {
  db.all('SELECT * FROM bridge_designs ORDER BY createdAt DESC', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

app.get('/api/designs/:id', (req, res) => {
  db.get('SELECT * FROM bridge_designs WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(row);
  });
});

app.post('/api/designs', (req, res) => {
  const { name, span, rise, riseSpanRatio, stoneCount, stabilityScore, settlement } = req.body;
  const sql = `INSERT INTO bridge_designs 
    (name, span, rise, riseSpanRatio, stoneCount, stabilityScore, settlement)
    VALUES (?, ?, ?, ?, ?, ?, ?)`;
  
  db.run(sql, [name, span, rise, riseSpanRatio, stoneCount, stabilityScore, settlement], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ id: this.lastID, message: '设计保存成功' });
  });
});

app.put('/api/designs/:id', (req, res) => {
  const { name, span, rise, riseSpanRatio, stoneCount, stabilityScore, settlement } = req.body;
  const sql = `UPDATE bridge_designs 
    SET name = ?, span = ?, rise = ?, riseSpanRatio = ?, stoneCount = ?, 
        stabilityScore = ?, settlement = ?
    WHERE id = ?`;
  
  db.run(sql, [name, span, rise, riseSpanRatio, stoneCount, stabilityScore, settlement, req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ message: '设计更新成功' });
  });
});

app.delete('/api/designs/:id', (req, res) => {
  db.run('DELETE FROM bridge_designs WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ message: '设计删除成功' });
  });
});

app.get('/api/snapshots/:designId', (req, res) => {
  db.all('SELECT * FROM structure_snapshots WHERE designId = ? ORDER BY step', [req.params.designId], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows.map(row => ({
      ...row,
      snapshotData: JSON.parse(row.snapshotData)
    })));
  });
});

app.post('/api/snapshots', (req, res) => {
  const { designId, snapshotData, step, phase } = req.body;
  const sql = `INSERT INTO structure_snapshots (designId, snapshotData, step, phase)
    VALUES (?, ?, ?, ?)`;
  
  db.run(sql, [designId, JSON.stringify(snapshotData), step, phase], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ id: this.lastID, message: '快照保存成功' });
  });
});

app.delete('/api/snapshots/:designId', (req, res) => {
  db.run('DELETE FROM structure_snapshots WHERE designId = ?', [req.params.designId], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ message: '快照删除成功' });
  });
});

app.get('/api/ancient-bridges', (req, res) => {
  db.all('SELECT * FROM ancient_bridges ORDER BY year ASC', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(rows);
  });
});

app.get('/api/ancient-bridges/:id', (req, res) => {
  db.get('SELECT * FROM ancient_bridges WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json(row);
  });
});

app.post('/api/analyze', (req, res) => {
  try {
    const { span, riseSpanRatio, stoneCount, stones, hardeningDay } = req.body;

    const geometry = new BridgeGeometry({
      span: span || 20,
      riseSpanRatio: riseSpanRatio || 0.3,
      stoneCount: stoneCount || 21,
      stoneThickness: 1.5
    });

    const analysis = new StructuralAnalysis(geometry);

    if (hardeningDay) {
      analysis.updateHardeningProgress(hardeningDay, true);
    }

    const stoneData = stones || geometry.stones;
    stoneData.forEach(s => s.isPlaced = true);

    const results = analysis.analyze(stoneData);

    const thrustLineData = analysis.thrustLine.toJSON();
    const mortarData = analysis.mortarHardening.toJSON();
    const settlementData = analysis.settlement.toJSON();

    res.json({
      success: true,
      geometry: geometry.toJSON(),
      analysis: results,
      thrustLine: thrustLineData,
      mortarHardening: mortarData,
      settlement: settlementData,
      stoneForces: thrustLineData.stoneForces
    });
  } catch (error) {
    console.error('结构分析错误:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/compare-bridges', (req, res) => {
  try {
    const bridges = req.body.bridges || [];
    const results = [];

    bridges.forEach(bridge => {
      const geometry = new BridgeGeometry({
        span: bridge.span,
        riseSpanRatio: bridge.riseSpanRatio,
        stoneCount: bridge.stoneCount,
        stoneThickness: 1.5
      });

      const analysis = new StructuralAnalysis(geometry);
      geometry.stones.forEach(s => s.isPlaced = true);
      const result = analysis.analyze(geometry.stones);

      results.push({
        name: bridge.name,
        parameters: {
          span: bridge.span,
          riseSpanRatio: bridge.riseSpanRatio,
          stoneCount: bridge.stoneCount,
          rise: geometry.rise
        },
        analysis: result
      });
    });

    res.json({
      success: true,
      comparisons: results
    });
  } catch (error) {
    console.error('桥梁对比分析错误:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/analysis/parametric', (req, res) => {
  try {
    const { span = 20, minRatio = 0.1, maxRatio = 0.5, steps = 9 } = req.query;
    const results = [];

    const stepSize = (parseFloat(maxRatio) - parseFloat(minRatio)) / (parseInt(steps) - 1);

    for (let i = 0; i < parseInt(steps); i++) {
      const ratio = parseFloat(minRatio) + i * stepSize;

      const geometry = new BridgeGeometry({
        span: parseFloat(span),
        riseSpanRatio: ratio,
        stoneCount: 21,
        stoneThickness: 1.5
      });

      const analysis = new StructuralAnalysis(geometry);
      geometry.stones.forEach(s => s.isPlaced = true);
      const result = analysis.analyze(geometry.stones);

      results.push({
        riseSpanRatio: ratio,
        rise: geometry.rise,
        horizontalThrust: result.horizontalThrust,
        stabilityScore: result.stabilityScore,
        maxCompressiveStress: result.maxCompressiveStress,
        settlement: result.totalSettlement
      });
    }

    res.json({
      success: true,
      span: parseFloat(span),
      parametricData: results
    });
  } catch (error) {
    console.error('参数分析错误:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
