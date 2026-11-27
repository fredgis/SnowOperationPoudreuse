"""Asks the published Val Poudreuse data agent a question through its MCP endpoint, with a Fabric bearer token.

The Assistants API the older external client used is retired, so this follows the MCP flow:
initialize, tools/list (the agent exposes one tool), then tools/call with the question.
Usage: python test_data_agent.py ["question"]
"""
import asyncio
import sys

from mcp import ClientSession
from mcp.client.streamable_http import create_mcp_http_client, streamable_http_client  # mcp >= 2

from common import WORKSPACE_ID, secrets, token

QUESTION = "Which lifts have long waits and bad reviews?"


async def ask(question):
    url = f"https://api.fabric.microsoft.com/v1/mcp/workspaces/{WORKSPACE_ID}/dataagents/{secrets()['data_agent_id']}/agent"
    http = create_mcp_http_client(headers={"Authorization": f"Bearer {token()}"})
    async with streamable_http_client(url, http_client=http) as (read, write, *_):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tool = (await session.list_tools()).tools[0]
            schema = getattr(tool, "input_schema", None) or getattr(tool, "inputSchema", None) or {}
            arg = next(iter(schema.get("properties", {})), "userQuestion")
            result = await session.call_tool(tool.name, {arg: question})
            return "\n".join(c.text for c in result.content if getattr(c, "text", None))


if __name__ == "__main__":
    question = sys.argv[1] if len(sys.argv) > 1 else QUESTION
    print("Q:", question)
    print("A:", asyncio.run(ask(question)))
