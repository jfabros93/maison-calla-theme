#!/usr/bin/env node
/**
 * Verify that all template settings and block types exist in section schemas
 */

const fs = require('fs');
const path = require('path');

const errors = [];
const warnings = [];

// Read all template files
const templatesDir = path.join(__dirname, 'templates');
const templates = fs.readdirSync(templatesDir)
  .filter(f => f.endsWith('.json'))
  .map(f => path.join(templatesDir, f));

// Also check sections/*.json (like footer-group.json)
const sectionsDir = path.join(__dirname, 'sections');
const sectionJsonFiles = fs.readdirSync(sectionsDir)
  .filter(f => f.endsWith('.json'))
  .map(f => path.join(sectionsDir, f));

const allTemplates = [...templates, ...sectionJsonFiles];

console.log(`Checking ${allTemplates.length} template files...\n`);

for (const templatePath of allTemplates) {
  const templateName = path.basename(templatePath);
  const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
  
  if (!template.sections) continue;
  
  for (const [sectionId, sectionData] of Object.entries(template.sections)) {
    const sectionType = sectionData.type;
    if (!sectionType) continue;
    
    // Skip @app blocks
    if (sectionType.startsWith('@')) continue;
    
    // Find section file
    const sectionFile = path.join(sectionsDir, `${sectionType}.liquid`);
    if (!fs.existsSync(sectionFile)) {
      warnings.push(`${templateName}: Section type "${sectionType}" file not found`);
      continue;
    }
    
    // Extract schema from section file
    const sectionContent = fs.readFileSync(sectionFile, 'utf8');
    const schemaMatch = sectionContent.match(/\{%\s*schema\s*%\}([\s\S]*?)\{%\s*endschema\s*%\}/);
    
    if (!schemaMatch) {
      warnings.push(`${templateName}: No schema found in ${sectionType}.liquid`);
      continue;
    }
    
    let schema;
    try {
      schema = JSON.parse(schemaMatch[1]);
    } catch (e) {
      errors.push(`${templateName}: Invalid JSON in ${sectionType}.liquid schema: ${e.message}`);
      continue;
    }
    
    // Check section settings
    if (sectionData.settings) {
      const schemaSettings = schema.settings || [];
      const schemaSettingIds = schemaSettings.map(s => s.id);
      
      for (const [settingKey, settingValue] of Object.entries(sectionData.settings)) {
        if (!schemaSettingIds.includes(settingKey)) {
          errors.push(`${templateName}: Section "${sectionId}" (${sectionType}) has setting "${settingKey}" not in schema`);
        }
      }
    }
    
    // Check block types
    if (sectionData.blocks) {
      const schemaBlocks = schema.blocks || [];
      const schemaBlockTypes = schemaBlocks.map(b => b.type);
      
      for (const [blockId, blockData] of Object.entries(sectionData.blocks)) {
        const blockType = blockData.type;
        
        // Skip @app blocks
        if (blockType && blockType.startsWith('@')) continue;
        
        if (blockType && !schemaBlockTypes.includes(blockType)) {
          errors.push(`${templateName}: Section "${sectionId}" has block type "${blockType}" not in schema`);
          continue;
        }
        
        // Check block settings
        if (blockData.settings) {
          const schemaBlock = schemaBlocks.find(b => b.type === blockType);
          if (!schemaBlock) continue;
          
          const blockSchemaSettings = schemaBlock.settings || [];
          const blockSchemaSettingIds = blockSchemaSettings.map(s => s.id);
          
          for (const [settingKey] of Object.entries(blockData.settings)) {
            if (!blockSchemaSettingIds.includes(settingKey)) {
              errors.push(`${templateName}: Block "${blockId}" (${blockType}) has setting "${settingKey}" not in schema`);
            }
          }
        }
      }
    }
  }
}

console.log('\n========== VERIFICATION RESULTS ==========\n');

if (errors.length === 0 && warnings.length === 0) {
  console.log('✓ All checks passed! No errors or warnings.\n');
  process.exit(0);
}

if (warnings.length > 0) {
  console.log(`⚠️  ${warnings.length} warning(s):\n`);
  warnings.forEach(w => console.log(`   ${w}`));
  console.log('');
}

if (errors.length > 0) {
  console.log(`✗ ${errors.length} error(s):\n`);
  errors.forEach(e => console.log(`   ${e}`));
  console.log('');
  process.exit(1);
}

console.log('✓ No schema errors found.\n');
process.exit(0);
