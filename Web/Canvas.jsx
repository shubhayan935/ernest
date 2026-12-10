import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Handle, MarkerType, NodeResizer, Position, ReactFlow, ReactFlowProvider, addEdge, applyEdgeChanges, applyNodeChanges, useReactFlow } from '@xyflow/react'
import { NodeViewWrapper } from '@tiptap/react'
import '@xyflow/react/dist/style.css'
import { canvasConnectionDrop, deleteCanvasSelection, layoutCanvas } from './model'
import { Icon } from './icons'

const arrow = { type: MarkerType.ArrowClosed, color: 'var(--faint)' }
const BoxFocus = createContext(null)
function Box({ id, data, selected, width, height }) {
  const { updateNodeData } = useReactFlow()
  const { focusId, setFocusId } = useContext(BoxFocus)
  const text = useRef(null)
  useLayoutEffect(() => {
    if (focusId !== id || !width || !height) return
    text.current.focus({ preventScroll: true })
    setFocusId(null)
  }, [focusId, id, width, height, setFocusId])
  return <div className={'diagram-box tint-' + (data.color ?? 5)}>
    <NodeResizer isVisible={selected} minWidth={96} minHeight={52} />
    <Handle type="target" position={Position.Left} />
    <textarea ref={text} aria-label="Box text" className="nodrag nowheel" placeholder="Type here"
      value={data.label} onChange={e => updateNodeData(id, { label: e.target.value })} />
    <Handle type="source" position={Position.Right} />
  </div>
}
const nodeTypes = { box: Box }

function Diagram({ value, change }) {
  const [full, setFull] = useState(false)
  const [focusId, setFocusId] = useState(null)
  const frame = useRef(null)
  const flow = useReactFlow()
  const nodes = value?.nodes ?? []
  const edges = value?.edges ?? []
  const selected = nodes.find(node => node.selected)
  const update = useCallback((nodes, edges) => change({ nodes, edges }), [change])
  function add(position, connection) {
    const id = crypto.randomUUID()
    const list = nodes.map(node => ({ ...node, selected: false }))
    list.push({ id, type: 'box', position, selected: true, data: { label: '' } })
    setFocusId(id)
    update(list, connection ? addEdge({ ...connection, id: crypto.randomUUID(), target: id, markerEnd: arrow }, edges) : edges)
  }
  function layout() {
    update(layoutCanvas(nodes, edges), edges)
    requestAnimationFrame(() => flow.fitView({ duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200, padding: 0.18 }))
  }
  function key(event) {
    if (event.key === 'Escape' && full) { event.stopPropagation(); setFull(false); return }
    if (event.metaKey && event.ctrlKey && event.key === 'f') { event.preventDefault(); event.stopPropagation(); setFull(!full); return }
    if (event.metaKey && event.altKey && event.key === 'l') { event.preventDefault(); event.stopPropagation(); layout(); return }
    const typing = event.target instanceof HTMLTextAreaElement
    if (typing && event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      frame.current?.focus({ preventScroll: true })
      return
    }
    if ((event.key === 'Backspace' || event.key === 'Delete') && !event.target.isContentEditable && !event.target.closest('textarea,input,select')) {
      event.preventDefault()
      event.stopPropagation()
      const remaining = deleteCanvasSelection(nodes, edges)
      if (remaining.nodes.length !== nodes.length || remaining.edges.length !== edges.length) update(remaining.nodes, remaining.edges)
      return
    }
    if (selected && (event.key === 'Tab' || (event.key === 'Enter' && (!typing || !event.shiftKey)))) {
      event.preventDefault()
      event.stopPropagation()
      const { x, y } = selected.position
      const side = event.key === 'Tab'
      add({ x: x + (side ? (selected.measured?.width ?? 176) + 56 : 0), y: y + (side ? 0 : 126) }, side ? { source: selected.id } : undefined)
    }
  }
  return <div className={'diagram' + (full ? ' diagram-full' : '')} ref={frame} tabIndex={0} onKeyDownCapture={key}>
    <div className="diagram-top">
      <span><Icon name="canvas" /> Canvas</span>
      <div>
        <button data-tooltip="Add box" aria-label="Add box" onClick={() => add({ x: 35 + 27 * nodes.length, y: 32 + 22 * nodes.length })}><Icon name="plus" /></button>
        <button data-tooltip="Auto layout" aria-label="Auto layout" onClick={layout}><Icon name="layout" /></button>
        <button data-tooltip={full ? 'Exit full screen' : 'Full screen'} aria-label="Canvas full screen" onClick={() => setFull(!full)}><Icon name={full ? 'close' : 'expand'} /></button>
      </div>
    </div>
    <div className="diagram-flow" onDoubleClick={e => {
      if (!e.target.classList.contains('react-flow__pane')) return
      add(flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
    }}>
      <BoxFocus.Provider value={{ focusId, setFocusId }}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView minZoom={0.2} maxZoom={2.5}
          panOnScroll zoomOnDoubleClick={false} deleteKeyCode={null} defaultEdgeOptions={{ markerEnd: arrow }}
          onNodesChange={changes => update(applyNodeChanges(changes, nodes), edges)}
          onEdgesChange={changes => update(nodes, applyEdgeChanges(changes, edges))}
          onConnect={connection => update(nodes, addEdge({ ...connection, markerEnd: arrow }, edges))}
          onConnectEnd={(event, connection) => {
            const drop = canvasConnectionDrop(event, connection, frame.current?.querySelector('.react-flow__pane'))
            if (drop) add(flow.screenToFlowPosition(drop.point), drop.connection)
          }}
          proOptions={{ hideAttribution: true }}>
          {!nodes.length && <p className="diagram-empty">Double-click to add a box</p>}
        </ReactFlow>
      </BoxFocus.Provider>
    </div>
    <div className="diagram-bottom">Tab adds a connected box <span>·</span> <kbd>⌘ ⌥ L</kbd> Auto layout</div>
  </div>
}

export function CanvasView({ node, editor }) {
  const id = node.attrs.id
  const store = editor.storage.canvas
  const [, redraw] = useState(0)
  useEffect(() => {
    store.refresh.set(id, () => redraw(n => n + 1))
    return () => { store.refresh.delete(id) }
  }, [id, store])
  return <NodeViewWrapper contentEditable={false}>
    <ReactFlowProvider>
      <Diagram value={store.data[id]} change={value => {
        store.data = { ...store.data, [id]: value }
        redraw(n => n + 1)
        editor.emit('canvasUpdate', { editor })
      }} />
    </ReactFlowProvider>
  </NodeViewWrapper>
}
