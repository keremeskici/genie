// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test, console2} from "forge-std/Test.sol";
import {GenieVault} from "../src/GenieVault.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @notice Fork test against the REAL deployed GenieVault on World Chain mainnet (480).
/// Exercises deposit -> setSpendingLimit -> agentTransfer -> self-withdraw against the
/// live contract, real USDC, and the real RE7 ERC-4626 yield vault. No mocks.
///
/// Run: forge test --match-contract GenieVaultForkTest --fork-url $RPC -vvv
contract GenieVaultForkTest is Test {
    // Live deployment (from .env / migration memory)
    GenieVault constant VAULT = GenieVault(0xe2ed3a7E9e051DE5ceA099B9E64b73B2Fee89E67);
    IERC20 constant USDC = IERC20(0x79A02482A880bCE3F13e09Da970dC34db4CD24d1);
    address constant AGENT = 0xBf879877e05430aC14fcEF6fE102DF29e264b114;

    address user = address(0xD00D);
    address recipient = address(0xCAFE);

    uint256 constant DEPOSIT = 25e6;      // 25 USDC
    uint256 constant SEND = 10e6;         // 10 USDC agent transfer

    function setUp() public {
        // Only meaningful on a World Chain mainnet fork. When run without --fork-url the
        // live addresses have no code, so skip rather than fail the default `forge test`.
        if (address(VAULT).code.length == 0) {
            vm.skip(true);
            return;
        }
        // Give the test user real USDC on the fork (stdstore finds the balance slot).
        deal(address(USDC), user, DEPOSIT);
        assertEq(USDC.balanceOf(user), DEPOSIT, "deal USDC failed");
    }

    function test_Fork_LiveContractWiring() public view {
        assertEq(address(VAULT.usdc()), address(USDC), "usdc mismatch");
        assertEq(VAULT.agent(), AGENT, "agent mismatch");
        assertFalse(VAULT.paused(), "vault is paused");
        console2.log("Live vault usdc:", address(VAULT.usdc()));
        console2.log("Live vault yieldVault:", address(VAULT.yieldVault()));
        console2.log("Live vault agent:", VAULT.agent());
    }

    function test_Fork_DepositCreditsShares() public {
        uint256 sharesBefore = VAULT.shares(user);

        vm.startPrank(user);
        USDC.approve(address(VAULT), DEPOSIT);
        VAULT.deposit(DEPOSIT);
        vm.stopPrank();

        uint256 sharesAfter = VAULT.shares(user);
        uint256 managed = VAULT.balanceOfAssets(user);

        console2.log("shares minted:", sharesAfter - sharesBefore);
        console2.log("balanceOfAssets (USDC 6dp):", managed);

        assertGt(sharesAfter, sharesBefore, "no shares minted");
        // Managed balance should be ~= deposit (allow 1 unit rounding from ERC4626)
        assertApproxEqAbs(managed, DEPOSIT, 1, "managed balance off");
        assertEq(USDC.balanceOf(user), 0, "user USDC not pulled");
    }

    function test_Fork_AgentTransfer_MovesFundsWithinLimit() public {
        // 1. User funds the vault (the one signed action)
        vm.startPrank(user);
        USDC.approve(address(VAULT), DEPOSIT);
        VAULT.deposit(DEPOSIT);
        vm.stopPrank();

        // 2. Agent mirrors the user's off-chain threshold on-chain
        vm.prank(AGENT);
        VAULT.setSpendingLimit(user, SEND);
        assertEq(VAULT.spendingLimit(user), SEND, "limit not set");

        // 3. Agent transfers on the user's behalf — NO user signature
        uint256 recipBefore = USDC.balanceOf(recipient);
        vm.prank(AGENT);
        VAULT.agentTransfer(user, recipient, SEND);

        uint256 recipAfter = USDC.balanceOf(recipient);
        console2.log("recipient received (USDC 6dp):", recipAfter - recipBefore);
        console2.log("user managed remaining:", VAULT.balanceOfAssets(user));

        assertEq(recipAfter - recipBefore, SEND, "recipient did not receive");
        assertApproxEqAbs(VAULT.balanceOfAssets(user), DEPOSIT - SEND, 2, "remaining balance off");
    }

    function test_Fork_AgentTransfer_RevertsOverLimit() public {
        vm.startPrank(user);
        USDC.approve(address(VAULT), DEPOSIT);
        VAULT.deposit(DEPOSIT);
        vm.stopPrank();

        vm.prank(AGENT);
        VAULT.setSpendingLimit(user, SEND);

        vm.prank(AGENT);
        vm.expectRevert(bytes("exceeds limit"));
        VAULT.agentTransfer(user, recipient, SEND + 1);
    }

    function test_Fork_OnlyAgentGuard() public {
        vm.expectRevert(bytes("only agent"));
        VAULT.agentTransfer(user, recipient, 1);
    }

    function test_Fork_UserSelfWithdrawEscapeHatch() public {
        vm.startPrank(user);
        USDC.approve(address(VAULT), DEPOSIT);
        VAULT.deposit(DEPOSIT);

        VAULT.withdrawAll();
        vm.stopPrank();

        console2.log("user USDC after withdrawAll:", USDC.balanceOf(user));
        assertApproxEqAbs(USDC.balanceOf(user), DEPOSIT, 2, "self-withdraw returned wrong amount");
        assertEq(VAULT.shares(user), 0, "shares not cleared");
    }
}
