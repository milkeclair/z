source ${z_main}

z.t.describe "z.process.scope.list"; {
  z.t.it "起点になるPIDを必須にする"; {
    z.process.scope.list
    z.t.expect.status.is.false
  }
}
