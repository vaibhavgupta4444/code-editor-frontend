import Editor from "@monaco-editor/react";
import * as ts from "typescript";
import { useRef, useEffect, useState } from "react";
import { Play } from "lucide-react";
import { io, Socket } from "socket.io-client";

interface CursorData {
    socketId: string;
    userName: string;
    position: { lineNumber: number; column: number };
}

const CodeEditor: React.FC = () => {
    const editorRef = useRef<any>(null);
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const socketRef = useRef<Socket | null>(null);
    const isRemoteChange = useRef(false);
    const [userName, setUserName] = useState<string>("");
    const [remoteCursors, setRemoteCursors] = useState<Map<string, CursorData>>(new Map());
    const cursorDecorations = useRef<string[]>([]);
    const cursorWidgets = useRef<Map<string, any>>(new Map());

    useEffect(() => {
        // Connect to Socket.IO server
        const socketUrl = import.meta.env.VITE_SOCKET_URL || "http://192.168.1.3:3001";
        socketRef.current = io(socketUrl);

        socketRef.current.on("connect", () => {
            console.log("Connected to Socket.IO server");
        });

        socketRef.current.on("name-assignment", (name: string) => {
            console.log("Assigned name:", name);
            setUserName(name);
        });

        socketRef.current.on("code-update", (code: string) => {
            if (editorRef.current && editorRef.current.getValue() !== code) {
                isRemoteChange.current = true;
                const currentPosition = editorRef.current.getPosition();
                editorRef.current.setValue(code);
                editorRef.current.setPosition(currentPosition);
                isRemoteChange.current = false;
            }
        });

        socketRef.current.on("cursor-update", (data: CursorData) => {
            console.log("Received cursor update:", data);
            setRemoteCursors(prev => {
                const newMap = new Map(prev);
                newMap.set(data.socketId, data);
                return newMap;
            });
        });

        socketRef.current.on("user-left", (socketId: string) => {
            setRemoteCursors(prev => {
                const newMap = new Map(prev);
                newMap.delete(socketId);
                return newMap;
            });
        });

        return () => {
            socketRef.current?.disconnect();
        };
    }, []);

    const handleEditorDidMount = (editor: any) => {
        editorRef.current = editor;

        // Listen for changes and emit to other users
        editor.onDidChangeModelContent(() => {
            if (!isRemoteChange.current) {
                const code = editor.getValue();
                socketRef.current?.emit("code-change", code);
            }
        });

        // Track cursor position and emit to others
        editor.onDidChangeCursorPosition((e: any) => {
            const position = e.position;
            socketRef.current?.emit("cursor-move", {
                position: { lineNumber: position.lineNumber, column: position.column }
            });
        });
    };

    // Update cursor decorations when remote cursors change
    useEffect(() => {
        if (!editorRef.current) return;

        console.log("Updating cursors, count:", remoteCursors.size);

        const colors = [
            '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', 
            '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2'
        ];

        // Remove old widgets
        cursorWidgets.current.forEach(widget => {
            editorRef.current.removeContentWidget(widget);
        });
        cursorWidgets.current.clear();

        // Create decorations and widgets for each cursor
        const newDecorations = Array.from(remoteCursors.values()).map((cursor, index) => {
            const color = colors[index % colors.length];
            
            // Create widget for cursor label
            const widget = {
                getId: () => `cursor.widget.${cursor.socketId}`,
                getDomNode: () => {
                    const node = document.createElement('div');
                    node.style.cssText = `
                        background: ${color};
                        color: white;
                        padding: 2px 6px;
                        border-radius: 3px;
                        font-size: 11px;
                        font-weight: 500;
                        position: absolute;
                        z-index: 1000;
                        white-space: nowrap;
                        pointer-events: none;
                    `;
                    node.textContent = cursor.userName;
                    return node;
                },
                getPosition: () => ({
                    position: {
                        lineNumber: cursor.position.lineNumber,
                        column: cursor.position.column
                    },
                    preference: [1] // ABOVE
                })
            };
            
            editorRef.current.addContentWidget(widget);
            cursorWidgets.current.set(cursor.socketId, widget);

            // Create cursor line decoration
            return {
                range: new (window as any).monaco.Range(
                    cursor.position.lineNumber,
                    cursor.position.column,
                    cursor.position.lineNumber,
                    cursor.position.column + 1
                ),
                options: {
                    className: 'remote-cursor-decoration',
                    beforeContentClassName: 'remote-cursor-line',
                    inlineClassName: `remote-cursor-inline-${index}`,
                    stickiness: 1
                }
            };
        });

        cursorDecorations.current = editorRef.current.deltaDecorations(
            cursorDecorations.current,
            newDecorations
        );

        // Inject CSS for cursor styling
        const styleId = 'remote-cursor-styles';
        if (!document.getElementById(styleId)) {
            const style = document.createElement('style');
            style.id = styleId;
            
            // Generate CSS for each color
            const colorStyles = colors.map((color, idx) => `
                .remote-cursor-inline-${idx} {
                    border-left: 2px solid ${color} !important;
                    animation: blink 1s infinite !important;
                }
            `).join('\\n');
            
            style.innerHTML = `
                ${colorStyles}
                .remote-cursor-line {
                    position: relative !important;
                }
                @keyframes blink {
                    0%, 49% { opacity: 1; }
                    50%, 100% { opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
    }, [remoteCursors]);

    const runCode = () => {
        const tsCode = editorRef.current.getValue();
        const jsCode = ts.transpileModule(tsCode, {
            compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
        }).outputText;
        
        if (iframeRef.current) {
            iframeRef.current.srcdoc = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 10px; }
                        .output { color: #f5f5f5; padding: 8px; margin: 4px 0; }
                    </style>
                </head>
                <body>
                    <div id="output-container"></div>
                    <script>
                        const outputContainer = document.getElementById('output-container');
                        
                        console.log = (...args) => {
                            const message = args.join(' ');
                            
                            const div = document.createElement('div');
                            div.className = 'output';
                            div.textContent = message;
                            outputContainer.appendChild(div);
                            
                            parent.postMessage({ type: 'log', message }, '*');
                        };
                        
                        console.error = (...args) => {
                            const message = args.join(' ');
                            const div = document.createElement('div');
                            div.className = 'output';
                            div.style.color = 'red';
                            div.textContent = 'Error: ' + message;
                            outputContainer.appendChild(div);
                            parent.postMessage({ type: 'error', message }, '*');
                        };
                        
                        try {
                            ${jsCode}
                        } catch(e) {
                            console.error(e.message);
                        }
                    </script>
                </body>
                </html>
            `;
        }
    };

    return (
        <div className="h-screen w-screen flex flex-col">
            <div className="bg-[#1E1E1E] p-4 flex justify-between items-center">
                <div className="text-white text-sm">
                    {userName && (
                        <span className="bg-blue-600 px-3 py-1 rounded-full">
                            You: {userName}
                        </span>
                    )}
                </div>
                <button onClick={runCode} className="text-white">
                    <Play />
                </button>
            </div>
            <div className="grow flex">
                <Editor
                    defaultLanguage="typescript"
                    defaultValue={`// TypeScript code\\nconst hello = (name: string) => {\\n  return "Hello " + name;\\n};\\n\\nconsole.log(hello("World"));\\nconsole.log("Code is running!");`}
                    theme="vs-dark"
                    onMount={handleEditorDidMount}
                    options={{
                        fontSize: 14,
                        minimap: { enabled: false },
                        automaticLayout: true,
                    }}
                />
                <iframe 
                    ref={iframeRef}
                    sandbox="allow-scripts"
                    style={{ 
                        width: '100%', 
                        display: 'block',
                        backgroundColor: '#1E1E1E'
                    }}
                />
            </div>
        </div>
    );
};

export default CodeEditor;
