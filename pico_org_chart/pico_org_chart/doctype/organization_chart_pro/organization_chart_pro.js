

frappe.ui.form.on('Organization Chart Pro', {
    setup: function(frm){
        frm.set_query("employee", function () {
			return {
				filters: {
					"company": frm.doc.company,
				}
			}
		});
    },
    refresh: function(frm) {
        cur_frm.page.set_title("")
        $('.page-head').css('height', '10px')
        $('.page-head').css("z-index", -1)

        frm.disable_save();
        frm.trigger('render_org_chart');
        
    },
    
    company: function(frm) {
        if (frm.doc.company) {
            frm.trigger('render_org_chart');
        } else {
            const container = frm.fields_dict.org_chart_html.$wrapper;
            container.empty();
        }
    },
    
    employee: function(frm) {
        if (frm.doc.company) {
            frm.trigger('render_org_chart');
        } else {
            const container = frm.fields_dict.org_chart_html.$wrapper;
            container.empty();
        }
    },
    show_department: function(frm){
        frm.trigger('render_org_chart');
    },
    show_employee_id: function(frm){
        frm.trigger('render_org_chart');
    },
    render_org_chart: function(frm) {
        frappe.require("apextree.bundle.js", () => {
            if (!window.ApexTree) {
                frappe.show_alert({
                    message: __('Loading organizational chart...'),
                    indicator: 'blue'
                });
                setTimeout(() => frm.trigger('render_org_chart'), 500);
                return;
            }
            
            if (!frm.doc.company) {
                frm.dashboard.add_indicator(__('Please select a company to view organizational chart'), 'blue');
                return;
            }
            
            renderChartData(frm);
        });
    }
});

function renderChartData(frm) {
    frappe.call({
        method: 'frappe.client.get_list',
        args: {
            doctype: 'Employee',
            filters: get_filters(frm),
            fields: ['name', 'employee_name', 'designation', 'reports_to', 'image', 'department', 'company_email', 'cell_number'],
            order_by: 'reports_to'
        },
        callback: function(r) {
            if (r.message) {
                initializeApexTreeChart(frm, r.message);
            }
        }
    });
}

function get_filters(frm) {
    let filters = {
        'company': frm.doc.company,
        'status': 'Active'
    };
    
    // If employee is selected, get that employee and all their descendants
    if (frm.doc.employee) {
        // We'll handle the subtree filtering in buildHierarchy
        // For now, get all employees to build the complete tree
    }
    
    return filters;
}

function initializeApexTreeChart(frm, employees) {
    const container = frm.fields_dict.org_chart_html.$wrapper;
    container.empty();
    
    // Create chart container
    const chartHTML = `
        <div class="org-chart-container">
            <div class="chart-controls" style="text-align: center; padding: 10px; background: #f8f9fa; border-radius: 5px;">
                <div class="btn-group" role="group">
                    <button class="btn btn-default btn-sm" id="layoutTop">Top</button>
                    <button class="btn btn-default btn-sm" id="layoutBottom">Bottom</button>
                    <button class="btn btn-default btn-sm" id="layoutLeft">Left</button>
                    <button class="btn btn-default btn-sm" id="layoutRight">Right</button>
                </div>
                <div class="btn-group" role="group" style="margin-left: 10px;">
                    <button class="btn btn-default btn-sm" id="fitScreen">Fit Screen</button>
                </div>
                <div class="btn-group" role="group" style="margin-left: 10px;">
                    <button class="btn btn-default btn-sm" id="downloadSVG">Download</button>
                </div>
            </div>
            <div id="chart-wrapper" style="width: 100%; height: 80vh; background: #f8f9fa; border: 1px solid #e0e0e0; border-radius: 5px; overflow: hidden;">
                <div id="svg-tree" style="width: 100%; height: 100%;"></div>
            </div>
        </div>
    `;
    
    container.append(chartHTML);
    
    // Build and render chart
    const hierarchy = buildHierarchy(employees, frm.doc.employee);
    const chartData = convertToApexTreeData(hierarchy);
    
    renderApexTree(frm, chartData);
}

{/* <div class="btn-group" role="group" style="margin-left: 10px;">
    <button class="btn btn-default btn-sm" id="downloadImage">Download Image</button>
    <button class="btn btn-default btn-sm" id="downloadPDF">Download PDF</button>
    <button class="btn btn-default btn-sm" id="downloadSVG">Download SVG</button>
</div> */}

function buildHierarchy(employees, selectedEmployee) {
    const employeeMap = {};
    let roots = [];
    
    // Create map of employees
    employees.forEach(emp => {
        employeeMap[emp.name] = {
            ...emp,
            children: []
        };
    });
    
    // Build complete hierarchy
    employees.forEach(emp => {
        if (emp.reports_to && employeeMap[emp.reports_to]) {
            employeeMap[emp.reports_to].children.push(employeeMap[emp.name]);
        } else {
            roots.push(employeeMap[emp.name]);
        }
    });
    
    // If employee is selected, filter to show only that employee and their descendants
    if (selectedEmployee && employeeMap[selectedEmployee]) {
        roots = [employeeMap[selectedEmployee]];
    }
    
    return roots;
}

function convertToApexTreeData(hierarchy) {
    if (hierarchy.length === 0) {
        return {
            id: 'no-employees',
            name: 'No Employees Found',
            category: 'Please check your filters'
        };
    }
    
    // If multiple roots, create a virtual root
    if (hierarchy.length > 1) {
        return {
            id: 'organization',
            name: 'Organization',
            category: 'Top Management',
            children: hierarchy.map(root => buildApexTreeNode(root))
        };
    }
    
    // Single root
    return buildApexTreeNode(hierarchy[0]);
}

function buildApexTreeNode(employee) {
    const node = {
        id: employee.name,
        data: {
            id: employee.name,
            name: employee.employee_name || employee.name,
            category: employee.designation || '',
            department: employee.department,
            email: employee.company_email,
            phone: employee.cell_number,
            image: employee.image
        }
    };
    
    if (employee.children && employee.children.length > 0) {
        node.children = employee.children.map(child => buildApexTreeNode(child));
    }
    
    return node;
}

function renderApexTree(frm, chartData) {
    if (!window.ApexTree) {
        console.error('ApexTree not available');
        return;
    }
    
    try {
        const options = {
            contentKey: 'data',
            width: '100%',
            height: '80vh',
            nodeWidth: 220,
            nodeHeight: getNodeHeight(frm),
            childrenSpacing: 100,
            siblingSpacing: 30,
            direction: 'top',
            fontSize: '14px',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
            fontWeight: '600',
            fontColor: '#2c3e50',
            borderWidth: 2,
            borderColor: '#3498db',
            canvasStyle: 'background: #f8f9fa;',
            enableToolbar: false,
            enableExpandCollapse: true,
            nodeTemplate:  (content) => {
                let additionalInfo = '';
        
                if (frm.doc.show_department && content.department) {
                    additionalInfo += `<div style="font-size: 11px; color: #7f8c8d; margin: 2px 0;">Dept: ${content.department}</div>`;
                }
                
                if (frm.doc.show_employee_id && content.id) {
                    additionalInfo += `<div style="font-size: 11px; color: #95a5a6; margin: 2px 0;">ID: ${content.id}</div>`;
                }
                
                return `
                    <div style="padding: 10px; text-align: center;">
                        <div style="font-weight: bold; font-size: 14px; color: #2c3e50; margin-bottom: 4px;">
                            ${content.name}
                        </div>
                        <div style="font-size: 12px; color: #7f8c8d; margin-bottom: 4px;">
                            ${content.category || ''}
                        </div>
                        ${additionalInfo}
                    </div>
                `;

            },
        };
        
        // Initialize ApexTree
        const tree = new window.ApexTree(document.getElementById('svg-tree'), options);
        const graph = tree.render(chartData);
        
        // Store graph instance for later use
        frm.orgChartGraph = graph;
        
        // Setup layout controls
        setupLayoutControls(graph);
        
        // Setup download controls
        setupDownloadControls(frm, graph);
        
        // Add custom styles
        addCustomStyles();
        
    } catch (error) {
        console.error('ApexTree rendering error:', error);
        showFallbackView(frm, chartData);
    }
}

function getNodeHeight(frm) {
    let height = 80; // Base height
    
    // Increase height if additional fields are shown
    if (frm.doc.show_department) height += 10;
    if (frm.doc.show_employee_id) height += 10;
    
    return height;
}

function getNodeTemplate(frm) {
    return function(node) {
        console.log(node)
        let additionalInfo = '';
        
        if (frm.doc.show_department && node.department) {
            additionalInfo += `<div style="font-size: 11px; color: #7f8c8d; margin: 2px 0;">Dept: ${node.department}</div>`;
        }
        
        if (frm.doc.show_employee_id && node.id) {
            additionalInfo += `<div style="font-size: 11px; color: #95a5a6; margin: 2px 0;">ID: ${node.id}</div>`;
        }
        
        return `
            <div style="padding: 10px; text-align: center;">
                <div style="font-weight: bold; font-size: 14px; color: #2c3e50; margin-bottom: 4px;">
                    ${node.name}
                </div>
                <div style="font-size: 12px; color: #7f8c8d; margin-bottom: 4px;">
                    ${node.category || ''}
                </div>
                ${additionalInfo}
            </div>
        `;
    };
}

function setupLayoutControls(graph) {
    // Layout change buttons
    document.getElementById('layoutTop').addEventListener('click', (e) => {
        graph.changeLayout('top');
        updateActiveButton(e.target);
    });
    
    document.getElementById('layoutBottom').addEventListener('click', (e) => {
        graph.changeLayout('bottom');
        updateActiveButton(e.target);
    });
    
    document.getElementById('layoutLeft').addEventListener('click', (e) => {
        graph.changeLayout('left');
        updateActiveButton(e.target);
    });
    
    document.getElementById('layoutRight').addEventListener('click', (e) => {
        graph.changeLayout('right');
        updateActiveButton(e.target);
    });
    
    // Fit screen button
    document.getElementById('fitScreen').addEventListener('click', (e) => {
        graph.fitScreen();
    });
    
    // Set initial active button
    document.getElementById('layoutTop').classList.add('active');
}

function setupDownloadControls(frm, graph) {
    // Download as Image
    // document.getElementById('downloadImage').addEventListener('click', (e) => {
    //     try {
    //         downloadAsImage(frm);
    //         frappe.show_alert({
    //             message: __('Organization chart downloaded as image'),
    //             indicator: 'green'
    //         });
    //     } catch (error) {
    //         console.error('Image download failed:', error);
    //         frappe.show_alert({
    //             message: __('Failed to download image'),
    //             indicator: 'red'
    //         });
    //     }
    // });
    
    // // Download as PDF
    // document.getElementById('downloadPDF').addEventListener('click', (e) => {
    //     try {
    //         downloadAsPDF(frm);
    //         frappe.show_alert({
    //             message: __('Organization chart downloaded as PDF'),
    //             indicator: 'green'
    //         });
    //     } catch (error) {
    //         console.error('PDF download failed:', error);
    //         frappe.show_alert({
    //             message: __('Failed to download PDF'),
    //             indicator: 'red'
    //         });
    //     }
    // });
    
    // Download as SVG
    document.getElementById('downloadSVG').addEventListener('click', (e) => {
        try {
            graph.exportToSvg('organization-chart.svg');
            frappe.show_alert({
                message: __('Organization chart downloaded as SVG'),
                indicator: 'green'
            });
        } catch (error) {
            console.error('SVG download failed:', error);
            frappe.show_alert({
                message: __('Failed to download SVG'),
                indicator: 'red'
            });
        }
    });
}

// Manual implementation of download functions
function sanitizeSvgForExport(svgElement) {
    // Clone so we don't modify the visible chart
    const cloned = svgElement.cloneNode(true);

    // Remove all image elements that may reference external resources
    const images = cloned.querySelectorAll('image, img');
    images.forEach(img => img.parentNode && img.parentNode.removeChild(img));

    // Ensure xmlns attribute exists (helps some browsers)
    if (!cloned.getAttribute('xmlns')) {
        cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    return cloned;
}

// function downloadAsImage(frm) {
//     const svgElement = document.querySelector('#svg-tree svg');
//     if (!svgElement) {
//         throw new Error('SVG element not found');
//     }

//     // Sanitize (remove external images that cause taint)
//     const safeSvg = sanitizeSvgForExport(svgElement);

//     // Serialize the safe SVG
//     const svgData = new XMLSerializer().serializeToString(safeSvg);

//     // Create canvas and draw
//     const canvas = document.createElement('canvas');
//     const ctx = canvas.getContext('2d');

//     const svgRect = svgElement.getBoundingClientRect();
//     // If width/height are 0, fall back to bounding client rect or set defaults
//     const width = svgRect.width || (safeSvg.viewBox && safeSvg.viewBox.baseVal.width) || 1200;
//     const height = svgRect.height || (safeSvg.viewBox && safeSvg.viewBox.baseVal.height) || 800;

//     canvas.width = Math.ceil(width);
//     canvas.height = Math.ceil(height);

//     const img = new Image();

//     // Using object URL is fine since svg only references internal resources now
//     const svgBlob = new Blob([svgData], {type: 'image/svg+xml;charset=utf-8'});
//     const url = URL.createObjectURL(svgBlob);

//     img.onload = function() {
//         try {
//             ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
//             URL.revokeObjectURL(url);

//             const imageData = canvas.toDataURL('image/png');
//             const downloadLink = document.createElement('a');
//             downloadLink.href = imageData;
//             downloadLink.download = `org-chart-${frm.doc.company || 'organization'}.png`;
//             document.body.appendChild(downloadLink);
//             downloadLink.click();
//             document.body.removeChild(downloadLink);
//         } catch (err) {
//             URL.revokeObjectURL(url);
//             throw err;
//         }
//     };

//     img.onerror = function(e) {
//         URL.revokeObjectURL(url);
//         console.error('Error loading SVG image for export', e);
//         throw new Error('Failed to load serialized SVG for export');
//     };

//     img.src = url;
// }

// function downloadAsPDF(frm) {
//     const svgElement = document.querySelector('#svg-tree svg');
//     if (!svgElement) {
//         throw new Error('SVG element not found');
//     }

//     // Sanitize SVG (remove external images)
//     const safeSvg = sanitizeSvgForExport(svgElement);
//     const svgData = new XMLSerializer().serializeToString(safeSvg);

//     const canvas = document.createElement('canvas');
//     const ctx = canvas.getContext('2d');

//     // Use scale for higher resolution
//     const scale = 2;
//     const svgRect = svgElement.getBoundingClientRect();
//     const width = svgRect.width || (safeSvg.viewBox && safeSvg.viewBox.baseVal.width) || 1200;
//     const height = svgRect.height || (safeSvg.viewBox && safeSvg.viewBox.baseVal.height) || 800;

//     canvas.width = Math.ceil(width * scale);
//     canvas.height = Math.ceil(height * scale);
//     ctx.setTransform(scale, 0, 0, scale, 0, 0); // scale drawing

//     const img = new Image();
//     const svgBlob = new Blob([svgData], {type: 'image/svg+xml;charset=utf-8'});
//     const url = URL.createObjectURL(svgBlob);

//     img.onload = function() {
//         try {
//             ctx.drawImage(img, 0, 0, width, height);
//             URL.revokeObjectURL(url);

//             // Convert to high-quality JPEG that can be printed/saved as PDF by user
//             const imageData = canvas.toDataURL('image/jpeg', 0.95);
//             const downloadLink = document.createElement('a');
//             downloadLink.href = imageData;
//             downloadLink.download = `org-chart-${frm.doc.company || 'organization'}.jpg`;
//             document.body.appendChild(downloadLink);
//             downloadLink.click();
//             document.body.removeChild(downloadLink);
//         } catch (err) {
//             URL.revokeObjectURL(url);
//             throw err;
//         }
//     };

//     img.onerror = function(e) {
//         URL.revokeObjectURL(url);
//         console.error('Error loading SVG image for PDF export', e);
//         throw new Error('Failed to load serialized SVG for export');
//     };

//     img.src = url;
// }


// function downloadAsSVG() {
//     const svgElement = document.querySelector('#svg-tree svg');
//     if (!svgElement) {
//         throw new Error('SVG element not found');
//     }
    
//     // Clone the SVG to avoid modifying the original
//     const clonedSvg = svgElement.cloneNode(true);
    
//     // Serialize SVG
//     const serializer = new XMLSerializer();
//     const svgData = serializer.serializeToString(clonedSvg);
    
//     // Create download link
//     const blob = new Blob([svgData], {type: 'image/svg+xml'});
//     const url = URL.createObjectURL(blob);
//     const downloadLink = document.createElement('a');
//     downloadLink.href = url;
//     downloadLink.download = 'org-chart.svg';
//     document.body.appendChild(downloadLink);
//     downloadLink.click();
//     document.body.removeChild(downloadLink);
//     URL.revokeObjectURL(url);
// }

function updateActiveButton(clickedButton) {
    // Remove active class from all layout buttons
    const buttons = document.querySelectorAll('.btn-group button');
    buttons.forEach(btn => {
        if (btn.id.startsWith('layout')) {
            btn.classList.remove('active');
        }
    });
    
    // Add active class to clicked button
    clickedButton.classList.add('active');
}

function addCustomStyles() {
    const customStyles = `
        <style>
            .apextree-node {
                cursor: pointer;
                transition: all 0.3s ease;
            }
            
            .apextree-node:hover {
                filter: brightness(1.05);
                transform: scale(1.02);
            }
            
            .org-chart-container {
                background: #f8f9fa;
                padding: 5px !important;
                border-radius: 8px;
                border: 1px solid #e9ecef;
            }
            
            .chart-controls .btn-group {
                margin-bottom: 5px;
            }
            
            .chart-controls .btn {
                margin: 0 2px;
                background: #6c757d;
                color: white;
                border: none;
                min-width: 60px;
            }
            
            .chart-controls .btn:hover,
            .chart-controls .btn.active {
                background: #3498db;
            }
            
            .chart-controls .btn.active {
                box-shadow: inset 0 2px 4px rgba(0,0,0,0.2);
            }
            
            #svg-tree {
                border-radius: 5px;
            }
        </style>
    `;
    
    $('head').append(customStyles);
}

function showFallbackView(frm, chartData) {
    const container = frm.fields_dict.org_chart_html.$wrapper;
    container.empty();
    
    const fallbackHTML = `
        <div class="alert alert-warning">
            <h4>Organizational Chart - Simple View</h4>
            <p>Using simplified view due to rendering issues.</p>
        </div>
        <div class="simple-org-view">
            ${renderSimpleTree(chartData, frm)}
        </div>
    `;
    
    container.append(fallbackHTML);
}

function renderSimpleTree(node, frm, level = 0) {
    if (!node) return '';
    
    let additionalInfo = '';
    
    if (frm.doc.show_department && node.department) {
        additionalInfo += `<br><small class="text-muted">Dept: ${node.department}</small>`;
    }
    
    if (frm.doc.show_employee_id && node.id) {
        additionalInfo += `<br><small class="text-muted">ID: ${node.id}</small>`;
    }
    
    let html = `
        <div class="simple-node" style="margin-left: ${level * 30}px; margin-bottom: 10px; padding: 10px; background: white; border-left: 3px solid #3498db; border-radius: 4px;">
            <strong>${node.name}</strong>
            <br>
            <small>${node.category || ''}</small>
            ${additionalInfo}
        </div>
    `;
    
    if (node.children) {
        node.children.forEach(child => {
            html += renderSimpleTree(child, frm, level + 1);
        });
    }
    
    return html;
}