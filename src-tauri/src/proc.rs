//! 자식 프로세스 공통 설정. Windows에서 콘솔 프로그램을 띄울 때 검은 창이 깜빡이지 않게 한다.

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// tokio Command용: Windows에서만 CREATE_NO_WINDOW를 붙이고, 다른 OS에서는 아무것도 하지 않는다.
pub fn quiet(cmd: &mut tokio::process::Command) -> &mut tokio::process::Command {
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

/// std Command용 (같은 효과).
pub fn quiet_std(cmd: &mut std::process::Command) -> &mut std::process::Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}
